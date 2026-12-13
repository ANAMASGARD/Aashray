import { sql } from "drizzle-orm";
import { type Part } from "@google/genai";
import { type z } from "zod";
import {
  draft,
  triage,
  judgment,
  responsePlan,
  analysis,
  type ReportForm,
  urgency,
  critical,
  preliminary,
  safeAdvice,
} from "@/lib/domain";
import {
  rows,
  one,
  transaction,
  notify,
  record,
  lock,
  json,
  geo,
  type Tx,
} from "./store";
import { ask, embed } from "./agents";
import { settings, Fault } from "./config";
import {
  candidates,
  eligible,
  vector,
  guidance,
  directory,
  type Query,
} from "./search";
import { bounded, readBlob } from "./media";
import { transcribe } from "./speech";
import { downloadTelegram } from "./telegram";

type Raw = Omit<ReportForm, "occurred" | "source"> & {
  id: string;
  owner: string | null;
  occurred: Date;
  duplicate: boolean;
  source: string;
};
type FileRow = { id: string; mime: string; path: string; hash: string };
const raw = (id: string) => one<Raw>(sql`select * from reports where id=${id}`);
const files = (id: string) =>
  rows<FileRow>(
    sql`select id,mime,path,hash from report_evidence where report_id=${id}`,
  );
export async function mark(
  id: string,
  stage: string,
  error: string | null = null,
  t?: Tx,
) {
  await rows(
    sql`update workflow_runs set stage=${stage},error=${error},updated_at=now() where report_id=${id} and stage!='Complete'`,
    t,
  );
}
async function output<T>(id: string, stage: string) {
  const [r] = await rows<{ output: T }>(
    sql`select output from report_analyses where report_id=${id} and stage=${stage} order by version desc limit 1`,
  );
  return r?.output;
}
async function persist(
  t: Tx,
  id: string,
  stage: string,
  result: unknown,
  model = settings().GEMINI_MODEL,
) {
  await rows(
    sql`insert into report_analyses(report_id,stage,model,output,files) values(${id},${stage},${model},${json(result)},(select coalesce(jsonb_agg(id),'[]') from report_evidence where report_id=${id})) on conflict do nothing`,
    t,
  );
}
export async function extract(id: string) {
  if (await output(id, "intake")) return;
  await mark(id, "Intake");
  const r = await raw(id);
  const job = await one<{ payload: { file?: string } }>(
    sql`select payload from outbox_events where key=${"process:" + id}`,
  );
  if (job.payload.file && !(await files(id)).length)
    await downloadTelegram(id, job.payload.file);
  if (!process.env.GOOGLE_API_KEY) return;
  const parts: Part[] = [];
  for (const f of await files(id)) {
    const b = await bounded(await readBlob(f.path));
    if (f.mime.startsWith("audio/") && process.env.GNANI_API_KEY) {
      const { text } = await transcribe(b);
      parts.push({ text: "Audio transcript: " + text });
      await transaction((t) =>
        persist(t, id, "audio:" + f.id, { text }, "prisma-v3.0"),
      );
    } else
      parts.push({
        inlineData: { data: b.toString("base64"), mimeType: f.mime },
      });
  }
  const result = await ask(
    "intake",
    draft,
    id,
    r.owner,
    {
      text: r.text,
      category: r.category,
      location: r.location,
      occurred: r.occurred,
    },
    parts,
  );
  await transaction((t) => persist(t, id, "intake", result));
}
export async function assess(id: string) {
  if (await output(id, "triage")) return;
  await mark(id, "Triage");
  const r = await raw(id),
    d = await output<z.infer<typeof draft>>(id, "intake");
  if (!d) return;
  const knowledge = await rows(
    sql`select id,body from knowledge_chunks limit 20`,
  );
  const a = await ask("triage", triage, id, r.owner, {
    draft: d,
    category: r.category,
    knowledge,
  });
  const tips = await guidance(a.category);
  a.guidanceIds = tips.map((t) => t.id);
  const result = analysis.parse({
    ...d,
    ...a,
    location: r.location,
    verificationStatus: "Unverified",
    recommendedActions: tips.map((c) => c.body),
  });
  await transaction(async (t) => {
    await persist(t, id, "triage", result);
    if (critical(result.urgency) || result.requiresImmediateAttention)
      await notify(t, "urgent:" + id, "Critical preliminary report", null, id);
  });
}
export async function correlate(id: string) {
  if (
    (
      await rows(
        sql`select report_id from incident_reports where report_id=${id}`,
      )
    ).length
  )
    return;
  await mark(id, "Correlation");
  const r = await raw(id),
    a = await output<z.infer<typeof analysis>>(id, "triage");
  const category = a?.category ?? r.category,
    summary = a?.summary ?? r.text.slice(0, 500);
  const q: Query = {
    id,
    point:
      r.location.accuracyMeters && r.location.accuracyMeters > 500
        ? undefined
        : r.location.point,
    category,
    occurred: r.occurred,
    summary,
    vector: a ? await embed(summary) : null,
  };
  const list = await candidates(q);
  const decision = a
    ? await ask("correlation", judgment, id, r.owner, {
        analysis: a,
        occurred: r.occurred,
        candidates: list,
        duplicate: r.duplicate,
        files: (await files(id)).map((f) => ({ mime: f.mime, hash: f.hash })),
      })
    : null;
  await consolidate(
    q,
    r,
    a,
    decision,
    list.map((c) => c.id),
  );
}
export async function consolidate(
  q: Query,
  r: Pick<Raw, "text" | "duplicate">,
  a: z.infer<typeof analysis> | undefined,
  d: z.infer<typeof judgment> | null,
  known: string[],
) {
  return transaction(async (t) => {
    // Recheck candidates under a short lock. No network or model calls inside this transaction.
    await lock(t, "incident-links");
    const [linked] = await rows<{ incident_id: string }>(
      sql`select incident_id from incident_reports where report_id=${q.id}`,
      t,
    );
    if (linked) return linked.incident_id;
    // A Telegram pin can arrive while inference is running.
    if (!q.point) {
      const row = await one<{ location: Raw["location"] }>(
        sql`select location from reports where id=${q.id}`,
        t,
      );
      if (row.location.source === "telegram")
        q = { ...q, point: row.location.point };
    }
    const [parent] = await rows<{ incident_id: string }>(
      sql`select l.incident_id from report_followups f join incident_reports l on l.report_id=f.parent where f.report_id=${q.id}`,
      t,
    );
    const current = await candidates(q, t);
    const match = current.find(
      (c) => c.id === d?.candidateId && known.includes(c.id),
    );
    const raced = current.find(
      (c) =>
        !known.includes(c.id) &&
        eligible(q, c) &&
        (c.summary === q.summary || c.similarity >= 0.96),
    );
    const target = parent
      ? { id: parent.incident_id, repeated: true }
      : d?.decision === "attach" && match && eligible(q, match)
        ? match
        : !known.length && d?.decision === "create"
          ? raced
          : undefined;
    const level = preliminary(r.text) ? "Critical" : (a?.urgency ?? "Unknown");
    let incident: string;
    if (target) {
      incident = target.id;
      const old = await one<{ urgency: z.infer<typeof urgency> }>(
        sql`select urgency from incidents where id=${incident} for update`,
        t,
      );
      const higher =
        urgency.options.indexOf(level) > urgency.options.indexOf(old.urgency);
      await rows(
        sql`update incidents set urgency=${higher ? level : old.urgency} where id=${incident}`,
        t,
      );
      if (!parent && (match?.media_match || match?.text_match))
        await rows(sql`update reports set duplicate=true where id=${q.id}`, t);
      if (higher) await record(t, incident, "Urgency increased");
    } else {
      const created = await one<{ id: string }>(
        sql`insert into incidents(title,summary,category,urgency,point,occurred) values(${a?.title ?? q.category + " report"},${q.summary},${q.category},${level},${geo(q.point)},${q.occurred}) returning id`,
        t,
      );
      incident = created.id;
      if (q.vector)
        await rows(
          sql`insert into incident_embeddings(incident_id,embedding) values(${incident},${vector(q.vector)})`,
          t,
        );
      if (d?.decision === "link" && match)
        await rows(
          sql`insert into incident_relations(incident_id,related,kind) values(${incident},${match.id},'Possible link • AI suggestion')`,
          t,
        );
    }
    await rows(
      sql`update notifications set incident_id=${incident} where report_id=${q.id} and incident_id is null`,
      t,
    );
    await rows(
      sql`insert into incident_reports(report_id,incident_id) values(${q.id},${incident})`,
      t,
    );
    const result = parent
      ? "Follow-up"
      : target
        ? "Attach"
        : d?.decision === "link" && match
          ? "Link"
          : !d || d.decision !== "create"
            ? "Review"
            : "Create";
    const reason = parent
      ? "Bound to original submission by reporter and report identity."
      : target === raced && target
        ? "Eligible near-identical report appeared during analysis."
        : target
          ? "Proposed match passed location, time, category and content checks."
          : !q.point
            ? "No reliable pin. Association requires review."
            : result === "Link"
              ? "Kept separate with a possible relationship."
              : result === "Review"
                ? "No approved eligible association. Human review required."
                : current.length
                  ? "No eligible association proposed."
                  : "No nearby candidate in the time window.";
    const evidence = await one<{
      provenance: { forwarded?: boolean };
      duplicate: boolean;
    }>(sql`select provenance,duplicate from reports where id=${q.id}`, t);
    const inputs = {
      proposal: d ?? undefined,
      model: d ? settings().GEMINI_MODEL : undefined,
      duplicate: evidence.duplicate,
      forwarded: !!evidence.provenance.forwarded,
      location: q.point ? "Point supplied" : "Unknown or imprecise",
      seen: known,
      candidates: current.map((c) => ({
        id: c.id,
        category: c.category,
        meters: Math.round(c.meters),
        minutes: Math.round(
          Math.abs(
            new Date(c.occurred).getTime() - new Date(q.occurred).getTime(),
          ) / 60000,
        ),
        identity: c.identity_match,
        media: c.media_match,
        text: c.text_match,
        compatible: c.category === q.category,
        similarity: c.embedded ? c.similarity : null,
        lexical: c.lexical,
        eligible: eligible(q, c),
      })),
    };
    await rows(
      sql`insert into fusion_checks(report_id,incident_id,inputs,decision,reason) values(${q.id},${incident},${json(inputs)},${result},${reason})`,
      t,
    );
    if (d) await persist(t, q.id, "correlation", d);
    await record(
      t,
      incident,
      target ? "New evidence received" : "New incident created",
    );
    if (!target)
      await notify(
        t,
        "review:" + q.id,
        result === "Review"
          ? "Admin review requested"
          : "Verification required",
        incident,
        q.id,
      );
    return incident;
  });
}
export async function summarize(id: string) {
  if (await output(id, "response")) return;
  const a = await output<z.infer<typeof analysis>>(id, "triage");
  if (!a) {
    await mark(
      id,
      "Manual review",
      "Configure GOOGLE_API_KEY for AI analysis.",
    );
    return;
  }
  await mark(id, "Response");
  const r = await raw(id);
  const snapshot = await one<{
    id: string;
    updated_at: Date;
    summary: string;
    title: string;
  }>(
    sql`select i.id,i.title,i.summary,i.updated_at::text as updated_at from incidents i join incident_reports l on i.id=l.incident_id where l.report_id=${id}`,
  );
  const [tips, resources, claims] = await Promise.all([
    guidance(a.category, await embed(a.summary)),
    directory(a.category, r.location.point),
    rows(
      sql`select output->'reporterClaims' claims from report_analyses join incident_reports using(report_id) where incident_id=${snapshot.id} and stage='intake' order by created_at desc limit 12`,
    ),
  ]);
  const result = await ask("response", responsePlan, id, r.owner, {
    snapshot,
    claims,
    analysis: a,
    resources,
    tips,
  });
  result.recommendedActions = result.recommendedActions.filter(safeAdvice);
  await transaction(async (t) => {
    await persist(t, id, "response", result);
    await rows(
      sql`update incidents set summary=${result.summary},updated_at=now() where id=${snapshot.id} and updated_at=${snapshot.updated_at}::timestamptz`,
      t,
    );
    await mark(id, "Complete", null, t);
    if (
      (
        await rows(
          sql`select parent from report_followups where report_id=${id}`,
          t,
        )
      ).length
    )
      await notify(
        t,
        "assessed:" + id,
        "Reporter update reassessed",
        snapshot.id,
        id,
      );
  });
}
export async function stage(
  id: string,
  step: "intake" | "triage" | "correlation" | "response",
) {
  try {
    await {
      intake: extract,
      triage: assess,
      correlation: correlate,
      response: summarize,
    }[step](id);
  } catch (e) {
    await mark(
      id,
      "Failed",
      e instanceof Fault
        ? e.message
        : step + " failed. Check service configuration and retry.",
    );
    await transaction((t) =>
      notify(t, "failed:" + id, "Admin review requested", null, id),
    );
    throw new Error("Processing step failed: " + step);
  }
}
