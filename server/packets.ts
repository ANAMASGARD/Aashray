import { randomBytes } from "node:crypto";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { access, audit } from "./dossier";
import {
  type Actor,
  type Tx,
  one,
  rows,
  transaction,
  json,
  lock,
} from "./store";
import {
  type Packet,
  packetText,
  packetOptions,
  disclaimer,
  type Options,
} from "@/lib/packet";
import { type Incident, type Original, official } from "@/lib/domain";
import { hash } from "./media";
import { Fault } from "./config";
const hindi: Record<Incident["category"], string> = {
  Flood: "बाढ़",
  Earthquake: "भूकंप",
  "Road accident": "सड़क दुर्घटना",
  "Medical emergency": "चिकित्सा आपातस्थिति",
  Fire: "आग",
  "Public safety": "सार्वजनिक सुरक्षा",
  "Food shortage": "खाद्य संकट",
  "Missing person": "लापता व्यक्ति",
  "Infrastructure damage": "बुनियादी ढाँचे में क्षति",
  Unknown: "अज्ञात घटना",
};
const unknown = "Unknown / अज्ञात",
  hidden = "Withheld";
type Snapshot = {
  category: Incident["category"];
  urgency: string;
  verification: string;
  status: string;
  occurred: string;
  observed: boolean;
  created_at: string;
  location: Original["location"];
  external: string | null;
  files: string[];
  facts: {
    field: string;
    value: string;
    classification: string;
    status: string;
    correction?: string;
  }[];
};
export function renderPacket(
  id: string,
  s: Snapshot,
  opt: Options,
  admin: boolean,
): Packet {
  const values = (...keys: string[]) =>
    s.facts
      .filter(
        (f) =>
          keys.includes(f.field) &&
          f.value !== "Unknown" &&
          f.status !== "Contradicted",
      )
      .map((f) => f.value);
  const list = (items: string[]) =>
    !opt.details ? [hidden] : items.length ? items : [unknown];
  const place = s.location;
  const exact = opt.location === "exact",
    visible = opt.location !== "hidden";
  const en = s.category + " reported. Independent confirmation unknown.";
  const hi = hindi[s.category] + " की सूचना मिली है। स्वतंत्र पुष्टि अज्ञात है।";
  const ai = values("summary"),
    translation = values(admin ? "hindiSummary" : "translatedSummary").find(
      (x) => /[\u0900-\u097f]/.test(x),
    );
  const verified = s.facts
    .filter(
      (f) => f.status === "Verified" || (admin && f.status === "Corrected"),
    )
    .map((f) => f.field + " · " + (f.correction || f.value));
  return {
    version: 1,
    caseId: id,
    category: s.category,
    recipient: opt.recipient,
    summary:
      opt.details && ai.length
        ? "AI draft · " + ai[admin ? ai.length - 1 : 0]
        : en,
    hindi: opt.details && translation ? "एआई सारांश · " + translation : hi,
    incidentTime: s.observed ? s.occurred : unknown,
    reportedAt: s.created_at,
    location: !visible
      ? hidden
      : [place.address, exact ? place.point?.join(", ") : null]
          .filter(Boolean)
          .join(" · ") || unknown,
    locationSource: visible ? place.source : hidden,
    accuracy: !visible
      ? hidden
      : place.accuracyMeters != null
        ? "±" + place.accuracyMeters + " m"
        : unknown,
    urgency: s.urgency,
    status: s.status,
    verification: s.verification,
    claims: list(values("reporterClaims")),
    observations: list(values("observedFacts")),
    people: opt.details
      ? (values("reportedPeopleAffected")[0] ?? unknown)
      : hidden,
    risks: list(values("hazards")),
    confirmed: list(verified),
    unknown: list(values("missingInformation", "uncertaintyReasons")),
    contradictions: list([
      ...values("contradictions"),
      ...s.facts.filter((f) => f.status === "Contradicted").map((f) => f.value),
    ]),
    evidence: !opt.manifest ? [hidden] : s.files.length ? s.files : [unknown],
    nextSteps: [
      "For immediate danger in India call 112. भारत में आपात स्थिति में 112 पर कॉल करें।",
      "Confirm the location and report any change to the operator. स्थान और बदलाव की जानकारी दें।",
    ],
    resources: ["India ERSS · 112 · " + official],
    officialResponse: s.external ?? "No external confirmation",
    contact: opt.includeContact && opt.contact ? opt.contact : hidden,
    disclaimer,
  };
}
async function snapshot(t: Tx, a: Actor, id: string, opt: Options) {
  await access(t, a, id);
  const s = await one<Snapshot>(
    sql`select i.category,i.urgency,i.verification,i.status,r.occurred,r.provenance->>'observed'='true' observed,r.created_at,r.location,
 (select state from handoff_events where incident_id=i.id and state!='Packet prepared' order by created_at desc limit 1) external,
 array(select mime from report_evidence where report_id=r.id order by id) files,
 coalesce((select json_agg(json_build_object('field',c.field,'value',c.value,'classification',c.classification,'status',v.status,'correction',v.correction) order by c.created_at,c.id)
 from incident_claims c left join report_analyses m on m.id=c.analysis_id
 left join lateral (select * from claim_reviews where claim_id=c.id order by created_at desc limit 1)v on true
 where c.report_id=r.id and (${a.admin} or m.id is null or m.stage in ('intake','triage'))
 and c.field not in ('Location','Attachments','Original statement','reportedLocation','submittedLocation')
 and (m.stage is distinct from 'response' or ${a.admin})),'[]') facts
 from incidents i join incident_reports l on l.incident_id=i.id join reports r on r.id=l.report_id where i.id=${id} and r.id=${opt.report} and (r.owner=${a.id} or ${a.admin})`,
    t,
  );
  return renderPacket(id, s, opt, a.admin);
}
const request = z
  .object({
    options: packetOptions,
    consent: z.literal(true),
    digest: z.string().length(64),
  })
  .strict();
export async function prepare(a: Actor, id: string, op: string, body: unknown) {
  return transaction(async (t) => {
    await lock(t, "incident-links");
    if (op === "revoke") {
      const { share } = z.object({ share: z.uuid() }).parse(body);
      await one(
        sql`update incident_shares set revoked_at=now() where incident_id=${id} and id=${share} and owner=${a.id} returning id`,
        t,
      );
      await audit(t, a, id, "revoked", { share });
      return { ok: true };
    }
    const preview = op === "preview";
    const input = preview ? null : request.parse(body);
    const options = input?.options ?? packetOptions.parse(body);
    const packet = await snapshot(t, a, id, options);
    const digest = hash(JSON.stringify({ packet, options }));
    if (!input) return { packet, digest };
    if (input.digest !== digest)
      throw new Fault(409, "The case or redactions changed. Preview again.");
    packet.generatedAt = new Date().toISOString();
    const { contact, ...approved } = options;
    const consent = {
      ...approved,
      includeContact: options.includeContact && !!contact,
    };
    if (op === "packet") {
      await audit(t, a, id, "packet prepared", {
        approved: consent,
        version: packet.version,
      });
      if (options.recipient === "Government or emergency authority")
        await rows(
          sql`insert into handoff_events(incident_id,actor,state,reference) select ${id},${a.id},'Packet prepared','Approved version 1' where not exists(select 1 from handoff_events where incident_id=${id})`,
          t,
        );
      return { packet };
    }
    if (op !== "share") throw new Fault(404, "Unknown operation.");
    const token = randomBytes(32).toString("base64url");
    const saved = await one<{ id: string; expires_at: string }>(
      sql`insert into incident_shares(incident_id,owner,token_hash,version,recipient,approved,packet,expires_at)
 values(${id},${a.id},${hash(token)},${packet.version},${options.recipient},${json(consent)},${json(packet)},now()+${options.hours}*interval '1 hour') returning id,expires_at`,
      t,
    );
    await audit(t, a, id, "link created", { ...saved, approved: consent });
    return { ...saved, token };
  });
}
export async function openPacket(input: unknown) {
  const { token } = z
    .object({ token: z.string().regex(/^[\w-]{43}$/) })
    .parse(input);
  return transaction(async (t) => {
    const s = await one<{ id: string; packet: Packet; incident_id: string }>(
      sql`select s.id,s.packet,s.incident_id from incident_shares s join users u on u.id=s.owner where token_hash=${hash(token)} and expires_at>clock_timestamp() and revoked_at is null for share of s`,
      t,
    );
    await rows(
      sql`insert into audit_logs(incident_id,action,detail) values(${s.incident_id},'link viewed',${json({ share: s.id })})`,
      t,
    );
    return { text: packetText(s.packet) };
  });
}
