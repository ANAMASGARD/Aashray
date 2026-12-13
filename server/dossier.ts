import { sql } from "drizzle-orm";
import { z } from "zod";
import {
  assessSources,
  claimReview,
  question,
  questionOptions,
  handoff,
  handoffStates,
  type Source,
  type Dossier,
} from "@/lib/trust";
import {
  rows,
  one,
  transaction,
  lock,
  notify,
  enqueue,
  record,
  json,
  type Actor,
  type Tx,
} from "./store";
import { Fault } from "./config";

export async function access(t: Tx, a: Actor, id: string) {
  return one(
    sql`select i.id from incidents i where i.id=${id} and i.status!='Merged' and (${a.admin} or exists(select 1 from incident_reports l join reports r on r.id=l.report_id where l.incident_id=i.id and r.owner=${a.id}))`,
    t,
  );
}
export async function audit(
  t: Tx,
  a: Actor,
  id: string,
  action: string,
  data: unknown,
) {
  await rows(
    sql`insert into audit_logs(actor,incident_id,action,detail) values(${a.id},${id},${action},${json(data)})`,
    t,
  );
}
export async function dossier(a: Actor, id: string): Promise<Dossier> {
  return transaction(async (t) => {
    await access(t, a, id);
    const facts = await rows<Dossier["facts"][number]>(
      sql`select c.id,c.field,c.value,c.report_id,c.origin,c.classification,c.evidence,coalesce(v.status,'Pending') status,v.created_at reviewed_at,
 ${a.admin ? sql`v.reviewer,v.related,v.reason,v.correction` : sql`null reviewer,null related,null reason,null correction`}
 from incident_claims c join incident_reports l on l.report_id=c.report_id join reports r on r.id=l.report_id
 left join report_analyses m on m.id=c.analysis_id left join lateral (select * from claim_reviews where claim_id=c.id order by created_at desc limit 1)v on true
 where l.incident_id=${id} and (${a.admin} or (r.owner=${a.id} and (m.id is null or m.stage in ('intake','triage') or m.stage like 'audio:%')))
 order by c.created_at,c.id`,
      t,
    );
    const checks = a.admin
      ? await rows<Dossier["checks"][number]>(
          sql`select f.* from fusion_checks f join incident_reports l using(report_id) where l.incident_id=${id} order by f.created_at desc`,
          t,
        )
      : [];
    const sources = a.admin
      ? await rows<Source>(
          sql`select r.id,r.source,case when r.owner is not null then 'account:'||r.owner else 'tg:'||r.sender end identity,r.fingerprint,r.duplicate,
 coalesce((r.provenance->>'forwarded')::boolean,false) forwarded,exists(select 1 from report_followups x where x.report_id=r.id) followup,
 array(select hash from report_evidence where report_id=r.id) hashes,extract(epoch from r.occurred)::float time,
 case when location?'point' then ST_Distance(i.point,ST_SetSRID(ST_MakePoint((location->'point'->>0)::float,(location->'point'->>1)::float),4326)::geography) end meters
 from incident_reports l join reports r on r.id=l.report_id join incidents i on i.id=l.incident_id where l.incident_id=${id} order by r.created_at`,
          t,
        )
      : [];
    const requests = await rows<Dossier["requests"][number]>(
      sql`select c.id,c.report_id,c.question,c.created_at,
 case when r.chat is null then 'Dashboard' when o.done then 'Telegram sent' when o.attempts>=5 then 'Failed' else 'Queued' end delivery,
 coalesce((select json_agg(json_build_object('id',s.id,'created_at',s.created_at,'text',s.text) order by s.created_at) from report_followups f join reports s on s.id=f.report_id where f.request=c.id and (${a.admin} or s.owner=${a.id})),'[]') responses
 from clarifications c join reports r on r.id=c.report_id join incident_reports l on l.report_id=c.report_id left join outbox_events o on o.key='ask:'||c.id
 where l.incident_id=${id} and (${a.admin} or r.owner=${a.id}) order by c.created_at desc`,
      t,
    );
    const handoffs = await rows<Dossier["handoffs"][number]>(
      sql`select state,created_at ${a.admin ? sql`,reference` : sql``} from handoff_events where incident_id=${id} order by created_at desc`,
      t,
    );
    const shares = await rows<Dossier["shares"][number]>(
      sql`select id,expires_at,recipient,revoked_at from incident_shares where incident_id=${id} and owner=${a.id} order by created_at desc`,
      t,
    );
    return {
      facts,
      checks,
      trust: a.admin ? assessSources(sources) : null,
      requests,
      handoffs,
      shares,
    };
  });
}
export async function coordinateCase(
  a: Actor,
  id: string,
  op: string,
  input: unknown,
) {
  return transaction(async (t) => {
    await lock(t, "incident-links");
    await access(t, a, id);
    if (op === "handoff") {
      const data = handoff.parse(input);
      const chain = await rows<{ state: string }>(
        sql`select state from handoff_events where incident_id=${id} order by created_at desc limit 1`,
        t,
      );
      const n = handoffStates.indexOf(data.state);
      if (
        n === 0 ||
        handoffStates.indexOf(chain[0]?.state as typeof data.state) !== n - 1
      )
        throw new Fault(
          409,
          "Prepare the packet and record each prior step first.",
        );
      if (n > 1 && !a.admin)
        throw new Fault(403, "Confirmations require an administrator.");
      await rows(
        sql`insert into handoff_events(incident_id,actor,state,reference) values(${id},${a.id},${data.state},${data.reference})`,
        t,
      );
      await audit(t, a, id, op, data);
      await record(t, id, data.state);
    } else {
      if (!a.admin) throw new Fault(403, "Administrator required.");
      if (op === "review") {
        const data = claimReview.parse(input);
        for (const claim of [data.claim, data.related].filter(Boolean))
          await one(
            sql`select c.id from incident_claims c join incident_reports l using(report_id) where c.id=${claim} and l.incident_id=${id}`,
            t,
          );
        if (data.related === data.claim)
          throw new Fault(400, "Select a different claim.");
        await rows(
          sql`insert into claim_reviews(claim_id,reviewer,status,correction,reason,related) values(${data.claim},${a.id},${data.status},${data.status === "Corrected" ? data.correction : null},${data.reason},${data.related ?? null})`,
          t,
        );
        await audit(t, a, id, op, data);
        await record(t, id, "Evidence reviewed");
      } else if (op === "questions") {
        const data = question.parse(input);
        const r = await one<{
          owner: string | null;
          chat: string | null;
          message: string;
          private: boolean;
        }>(
          sql`select owner,chat,message,provenance->>'chatType'='private' as private from reports r join incident_reports l on l.report_id=r.id where r.id=${data.report} and l.incident_id=${id}`,
          t,
        );
        if (
          r.chat &&
          !r.private &&
          !z.enum(questionOptions).safeParse(data.question).success
        )
          throw new Fault(400, "Only standard prompts may be sent to groups.");
        if (!r.owner && !r.chat) throw new Fault(409, "Reporter unavailable.");
        const saved = await one<{ id: string }>(
          sql`insert into clarifications(report_id,actor,question) values(${data.report},${a.id},${data.question}) returning id`,
          t,
        );
        if (r.owner)
          await notify(
            t,
            "ask:" + saved.id,
            "Clarification requested",
            id,
            data.report,
            r.owner,
          );
        if (r.chat)
          await enqueue(t, "ask:" + saved.id, "telegram", data.report, {
            chat: r.chat,
            text:
              data.question +
              " Reply directly to this message. Share only non-sensitive details visible to this chat.",
            replyTo: r.message,
            question: saved.id,
          });
        await audit(t, a, id, op, { ...data, id: saved.id });
      } else if (op === "association") {
        const data = z
          .object({
            report: z.uuid(),
            decision: z.enum(["Accept", "Reject"]),
            reason: z.string().trim().min(2).max(500),
          })
          .parse(input);
        await one(
          sql`select f.report_id from fusion_checks f join incident_reports l using(report_id) where f.report_id=${data.report} and l.incident_id=${id}`,
          t,
        );
        await audit(t, a, id, op, data);
      } else throw new Fault(404, "Unknown case operation.");
    }
    return { ok: true };
  });
}
