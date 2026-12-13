import { sql } from "drizzle-orm";
import {
  type Actor,
  rows,
  one,
  geo,
  json,
  record,
  coords,
  transaction,
  lock,
} from "./store";
import { csv, Fault } from "./config";
import { change, transitions, resource, type Status } from "@/lib/domain";
import { guidance } from "./search";
export function scope(a: Actor) {
  return a.admin
    ? sql`true`
    : sql`exists(select 1 from incident_reports x join reports r on r.id=x.report_id where x.incident_id=i.id and r.owner=${a.id})`;
}
export async function list(
  a: Actor,
  offset: number,
  id?: string,
  bounds?: number[],
) {
  const box = bounds
    ? sql`and (i.point is null or st_intersects(i.point::geometry,st_makeenvelope(${bounds[0]},${bounds[1]},${bounds[2]},${bounds[3]},4326)))`
    : sql``;
  return rows<{
    id: string;
    category: string;
  }>(sql`select i.id,i.created_at,i.updated_at,i.status,i.category,i.urgency,i.verification,
 ${
   a.admin
     ? sql`i.title,i.summary,i.assigned,i.merged_into,${coords(sql`i.point`)} point,(select count(*)::int from incident_reports where incident_id=i.id) total`
     : sql`i.category||' report' title,'' summary,(select r.location->'point' from incident_reports l join reports r on r.id=l.report_id where l.incident_id=i.id and owner=${a.id} limit 1) point,1 total`
 }
 from incidents i where ${scope(a)} ${id ? sql`and i.id=${id}` : sql`and i.status!='Merged'`} ${box} order by updated_at desc,i.id limit ${bounds ? 500 : 50} offset ${offset}`);
}
export async function originals(
  a: Actor,
  offset: number,
  incident?: string,
  id?: string,
) {
  return rows(sql`select r.id,r.created_at,r.text,r.source,r.category,r.location,r.duplicate,r.occurred,w.stage,w.error,l.incident_id,
 coalesce((select json_agg(json_build_object('id',f.id,'mime',f.mime,'hash',f.hash)) from report_evidence f where f.report_id=r.id),'[]') files,
 coalesce((select json_agg(json_build_object('stage',v.stage,'version',v.version,'model',v.model,'output',v.output,'created_at',v.created_at) order by v.created_at) from report_analyses v where v.report_id=r.id and (${a.admin} or v.stage in ('intake','triage') or v.stage like 'audio:%')),'[]') analyses
 from reports r join workflow_runs w on w.report_id=r.id left join incident_reports l on l.report_id=r.id
 where (${a.admin} or r.owner=${a.id}) ${incident ? sql`and l.incident_id=${incident}` : sql``} ${id ? sql`and r.id=${id}` : sql``} order by r.created_at desc limit 50 offset ${offset}`);
}
export async function detail(a: Actor, id: string, offset: number) {
  const [incident] = await list(a, 0, id);
  if (!incident) throw new Fault(404, "Incident unavailable.");
  const [reports, timeline, notes, relations, tips] = await Promise.all([
    originals(a, offset, id),
    rows(
      sql`select kind,created_at from incident_events where incident_id=${id} order by id desc limit 100`,
    ),
    a.admin
      ? rows(
          sql`select action,detail,created_at from audit_logs where incident_id=${id} order by created_at desc limit 100`,
        )
      : [],
    a.admin
      ? rows(
          sql`select case when incident_id=${id} then related else incident_id end id,kind from incident_relations where incident_id=${id} or related=${id}`,
        )
      : [],
    guidance(incident.category),
  ]);
  return { incident, reports, timeline, notes, relations, guidance: tips };
}
export async function stats() {
  const [counts, sources, stages] = await Promise.all([
    one(
      sql`select count(*)::int incidents,count(*) filter(where status!='Resolved' and verification!='Rejected')::int active,count(*) filter(where urgency='Critical' and status!='Resolved')::int critical,count(*) filter(where verification='Unverified')::int unverified,count(*) filter(where verification='Corroborated')::int corroborated,count(*) filter(where status='Resolved')::int resolved,count(*) filter(where status='Open' and verification in ('Unverified','Corroborated'))::int pending,(select count(*)::int from reports) reports from incidents where status!='Merged'`,
    ),
    rows(sql`select source,count(*)::int total from reports group by source`),
    rows(
      sql`select stage,count(*)::int total from workflow_runs group by stage`,
    ),
  ]);
  return { counts, sources, stages };
}
export async function update(a: Actor, id: string, input: unknown) {
  if (!a.admin) throw new Fault(403, "Administrator required.");
  const data = change.parse(input);
  return transaction(async (t) => {
    await lock(t, "incident-links");
    const before = await one<{
      status: Status;
      category: string;
      urgency: string;
      verification: string;
    }>(
      sql`select status,category,urgency,verification,assigned,${coords(sql`point`)} point from incidents where id=${id} and status!='Merged' for update`,
      t,
    );
    const status = transitions[before.status][data.action];
    let kind = "",
      next = id;
    if (data.action === "link" || data.action === "unlink") {
      if (data.target === id) throw new Fault(400, "Choose another incident.");
      await one(sql`select id from incidents where id=${data.target}`, t);
      if (data.action === "link")
        await rows(
          sql`insert into incident_relations(incident_id,related,kind) values(${id},${data.target},'Related by reviewer') on conflict do nothing`,
          t,
        );
      else
        await rows(
          sql`delete from incident_relations where ((incident_id=${id} and related=${data.target}) or (incident_id=${data.target} and related=${id})) and kind in ('Related by reviewer','Possible link • AI suggestion')`,
          t,
        );
      kind = "Incident relationship reviewed";
    } else if (data.action === "merge") {
      if (data.target === id)
        throw new Fault(400, "Choose a different incident.");
      await one(
        sql`select id from incidents where id=${data.target} and status not in ('Resolved','Merged') for update`,
        t,
      );
      await record(t, id, "Reports merged");
      await rows(
        sql`update incident_reports set incident_id=${data.target} where incident_id=${id}`,
        t,
      );
      await rows(
        sql`update incidents set status='Merged',merged_into=${data.target} where id=${id}`,
        t,
      );
      next = data.target;
      kind = "Reports combined";
    } else if (data.action === "split") {
      const created = await one<{ id: string }>(
        sql`insert into incidents(title,summary,category,urgency,point,occurred) select r.category||' report',left(r.text,500),r.category,${before.urgency},case when location->'point' is not null then st_setsrid(st_makepoint((location->'point'->>0)::float,(location->'point'->>1)::float),4326)::geography end,r.occurred from reports r join incident_reports l on r.id=l.report_id where r.id=${data.report} and l.incident_id=${id} and (select count(*) from incident_reports where incident_id=${id})>1 returning id`,
        t,
      );
      await rows(
        sql`update incident_reports set incident_id=${created.id} where report_id=${data.report}`,
        t,
      );
      await record(t, id, "Report separated for review");
      next = created.id;
      kind = "Incident separated";
    } else if (data.action === "note") {
      kind = "Internal note";
    } else if (data.action === "correct") {
      await rows(
        sql`update incidents set category=${data.category},urgency=${data.urgency} ${data.point ? sql`,point=${geo(data.point)}` : sql``} where id=${id}`,
        t,
      );
      await rows(
        sql`delete from incident_embeddings where incident_id=${id} and ${data.category !== before.category}`,
        t,
      );
      kind = data.point ? "Incident location updated" : "Assessment corrected";
    } else if (data.action === "verify" || data.action === "reject") {
      const v = data.action === "verify" ? "Verified" : "Rejected";
      await rows(sql`update incidents set verification=${v} where id=${id}`, t);
      kind = v;
    } else if (data.action === "approve") {
      if (before.verification !== "Verified" || before.status === "Resolved")
        throw new Fault(409, "Verify an active incident first.");
      kind = "Escalation approved internally • no dispatch";
    } else {
      if (!status) throw new Fault(409, "Invalid status transition.");
      if (data.action === "assign") {
        await one(
          sql`select id from users left join user_roles on id=user_id where id=${data.staff} and (role='admin' or ${csv("ADMIN_CLERK_USER_IDS").includes(data.staff)})`,
          t,
        );
        await rows(
          sql`update incidents set assigned=${data.staff} where id=${id}`,
          t,
        );
      }
      await rows(sql`update incidents set status=${status} where id=${id}`, t);
      kind = status;
    }
    if (next !== id) {
      await rows(
        sql`update incident_shares set revoked_at=now() where revoked_at is null and incident_id in (${id},${next})`,
        t,
      );
      await rows(
        sql`insert into audit_logs(actor,incident_id,action,detail) values(${a.id},${next},${data.action},${json({ from: id, data })})`,
        t,
      );
    }
    if (next !== id) {
      await rows(
        sql`insert into incident_relations(incident_id,related,kind) values(${id},${next},${kind}) on conflict do nothing`,
        t,
      );
    }
    await rows(
      sql`insert into audit_logs(actor,incident_id,action,detail) values(${a.id},${id},${data.action},${json({ before, data, next })})`,
      t,
    );
    if (data.action !== "note") await record(t, next, kind);
    return { id: next };
  });
}
export async function saveResource(a: Actor, body: unknown, id?: string) {
  if (!a.admin) throw new Fault(403, "Administrator required.");
  if (!a.admin) throw new Fault(403, "Administrator required.");
  const r = resource.parse(body);
  if (
    (r.confirm_check || r.availability?.startsWith("Confirmed")) &&
    (!r.verified || !r.authority)
  )
    throw new Fault(400, "Provide a verified source and checking authority.");
  return transaction(async (t) => {
    const saved = await one<{ id: string }>(
      sql`insert into resources(id,name,kind,categories,point,url,contact,verified) values(${id ?? crypto.randomUUID()},${r.name},${r.kind},array(select jsonb_array_elements_text(${json(r.categories)})),${geo(r.point)},${r.url},${r.contact},${r.verified})
 on conflict(id) do update set name=excluded.name,kind=excluded.kind,categories=excluded.categories,point=excluded.point,url=excluded.url,contact=excluded.contact,verified=excluded.verified,updated_at=now() returning id`,
      t,
    );
    await rows(
      sql`update resources set availability=${r.availability ?? "Unknown"},authority=${r.authority ?? null},capacity=${r.capacity ?? null},accessibility=${r.accessibility ?? null},fresh_hours=${r.fresh_hours ?? 24},verified_at=${r.confirm_check && r.verified ? new Date() : null} where id=${saved.id}`,
      t,
    );
    await rows(
      sql`insert into audit_logs(actor,action,detail) values(${a.id},'resource',${json({ ...saved, ...r })})`,
      t,
    );
    return saved;
  });
}
