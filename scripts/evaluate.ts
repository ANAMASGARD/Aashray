// Deterministic replay. Expected labels are kept separate from the candidate search.
import { sql } from "drizzle-orm";
import {
  analysis,
  preliminary,
  critical,
  category,
  type Point,
} from "../lib/domain";
import { assessSources } from "../lib/trust";
import { consolidate } from "../server/pipeline";
import { submit } from "../server/intake";
import { eligible, candidates, type Query } from "../server/search";
import { rows, json } from "../server/store";
import { dossier, coordinateCase } from "../server/dossier";
import { prepare } from "../server/packets";
import { hash } from "../server/media";
import type { Options } from "../lib/packet";
import assert from "node:assert/strict";

const url = process.env.TEST_DATABASE_URL;
if (
  !url ||
  !/^postgres(ql)?:\/\/[^/]*@127\.0\.0\.1:\d+\/aashray_test$/.test(url)
)
  throw Error(
    "Use a disposable loopback aashray_test database. See docs/EVALUATION.md.",
  );
process.env.DATABASE_URL = url;
for (const k of [
  "GOOGLE_API_KEY",
  "TELEGRAM_BOT_TOKEN",
  "TELEGRAM_ADMIN_CHAT_ID",
  "GNANI_API_KEY",
  "BLOB_READ_WRITE_TOKEN",
])
  delete process.env[k];

const samples = [
  // channel, input, truth group, saved model category, urgency, expected urgent, language
  ["telegram", "स्कूल के पास बच्चे फंसे हैं।", "A", "Flood", "Critical", true, "Hindi"],
  [
    "voice",
    "School ke paas paani rising, gate blocked",
    "A",
    "Flood",
    "High",
    true,
    "Hinglish",
  ],
  ["telegram", "स्कूल के पास बच्चे फंसे हैं।", "A", "Flood", "Critical", true, "Hindi"],
  [
    "web",
    "Road accident by the gate",
    "B",
    "Road accident",
    "High",
    true,
    "English",
  ],
  [
    "web",
    "Water here but the school gate is open",
    "A",
    "Flood",
    "Moderate",
    false,
    "English",
  ],
  [
    "telegram",
    "School ke paas paani rising, gate blocked",
    "A",
    "Flood",
    "Moderate",
    false,
    "Hinglish",
  ],
  [
    "web",
    "Person unconscious, no position available",
    "C",
    "Medical emergency",
    "Low",
    true,
    "English",
  ],
  ["web", "Fire, pin accuracy unknown", "D", "Fire", "High", true, "English"],
  [
    "voice",
    "Road accident, another view",
    "B",
    "Road accident",
    "High",
    true,
    "English",
  ],
  [
    "web",
    "पानी बढ़ रहा है, स्थान अज्ञात",
    "E",
    "Flood",
    "Moderate",
    false,
    "Hindi",
  ],
] as const;
async function run() {
  const seed = crypto.randomUUID(),
    admin = { admin: true, id: seed },
    owner = "eval-" + seed;
  await rows(
    sql`insert into users(id,created_at,updated_at) values(${seed},now(),now()),(${owner},now(),now())`,
  );
  const durations: number[] = [],
    clusters: string[] = [];
  let complete = 0,
    unsupported = 0,
    total = 0,
    missed = 0,
    urgent = 0,
    provenance = 0,
    count = 0,
    privatePass = 0,
    corrections = 0;
  // Separate replays spatially from earlier runs. No demo rows enter a shared database.
  const center = [-150 + Math.random() * 15, -50 + Math.random() * 10];
  const stamp = Date.now();
  for (const [
    i,
    [source, text, , kind, urgency, expected, language],
  ] of samples.entries()) {
    const start = performance.now();
    const point: Point | undefined = [6, 9].includes(i)
      ? undefined
      : [center[0] + i * 0.00012, center[1]];
    const location = {
      source: point ? ("manual" as const) : ("unknown" as const),
      point,
      accuracyMeters: i === 7 ? 5000 : 15,
    };
    const occurred = new Date(stamp - (samples.length - i) * 60000);
    const forward = i === 2 || i === 5;
    const report = await submit(
      {
        key: crypto.randomUUID(),
        source: source === "voice" ? "voice" : "web",
        text,
        location,
        category: "Unknown",
        evidence: [],
        occurred: occurred.toISOString(),
      },
      source === "telegram" ? null : owner,
      source === "telegram"
        ? {
            chat: seed,
            sender: seed + i,
            update: seed + i,
            message: String(i),
            forwarded: forward,
          }
        : undefined,
    );
    const id = report.id!;
    if (i === 0 || i === 2)
      await rows(
        sql`insert into report_evidence(id,report_id,path,mime,bytes,hash) values(${crypto.randomUUID()},${id},${seed + i},'image/png',1,${hash(seed + "fixture-image")})`,
      );
    const summary = kind + " report";
    const draft = analysis.parse({
      title: summary,
      summary,
      originalLanguage: language,
      translatedSummary: "घटना की सूचना",
      reportedLocation: "",
      reportedTime: "",
      reportedPeopleAffected: null,
      hazards: [],
      observedFacts: [],
      reporterClaims: [text, ...(i === 6 ? ["School location"] : [])],
      missingInformation: point ? [] : ["Location"],
      category: category.parse(kind),
      urgency,
      aiInferences: [],
      uncertaintyReasons: [],
      requiresImmediateAttention: expected,
      guidanceIds: [],
      location,
      verificationStatus: "Unverified",
      recommendedActions: [],
    });
    const fields = [
      draft.category,
      draft.urgency,
      draft.originalLanguage,
      draft.reporterClaims[0],
      draft.summary,
    ];
    complete += fields.filter(Boolean).length;
    // One deliberate unsupported model field (campus not stated) tests the scorer.
    const predictions = draft.reporterClaims;
    unsupported += predictions.filter((v) => !text.includes(v)).length;
    total += predictions.length;
    await rows(
      sql`insert into report_analyses(report_id,stage,model,output,files) values(${id},'intake','synthetic',${json(draft)},'[]')`,
    );
    const q: Query = {
      id,
      category: kind,
      occurred,
      point: location.accuracyMeters > 500 ? undefined : point,
      summary,
      vector: [1, ...Array(767).fill(0)],
    };
    const list = await candidates(q),
      candidate = list.find((m) => eligible(q, m));
    const caseId = await consolidate(
      q,
      { text, duplicate: forward },
      draft,
      {
        decision: candidate ? "attach" : "create",
        candidateId: candidate?.id ?? null,
        reason: "Deterministic candidate rule",
        contradictions: i === 4 ? ["Gate status disputed"] : [],
      },
      list.map((m) => m.id),
    );
    await rows(sql`update outbox_events set done=true where report_id=${id}`);
    await rows(
      sql`update workflow_runs set stage='Complete' where report_id=${id}`,
    );
    clusters.push(caseId);
    const options: Options = {
      report: id,
      recipient: "Family or trusted contact",
      hours: 1,
      location: "hidden",
      manifest: false,
      details: false,
      includeContact: false,
      contact: "",
    };
    const snapshot = await prepare(admin, caseId, "preview", options);
    durations.push(performance.now() - start);
    if ("packet" in snapshot) {
      const serialized = JSON.stringify(snapshot.packet);
      if (
        ![text, owner, seed, id, center[1].toString()].some((v) =>
          serialized.includes(v),
        )
      )
        privatePass++;
    }
    const facts = (await dossier(admin, caseId)).facts.filter(
      (f) => f.report_id === id,
    );
    count += facts.length;
    provenance += facts.filter(
      (f) => f.origin.channel && f.origin.submitted && f.id && f.report_id,
    ).length;
    if (expected) {
      urgent++;
      if (!critical(urgency) && !preliminary(text)) missed++;
    }
    if (i === 4) {
      await coordinateCase(admin, caseId, "review", {
        claim: facts[0].id,
        status: "Corrected",
        correction: "Gate status disputed",
        reason: "Synthetic correction",
      });
      corrections++;
    }
  }
  let tp = 0,
    fp = 0,
    fn = 0,
    neg = 0;
  for (const [i, c] of clusters.entries())
    for (let j = 0; j < i; j++) {
      const same = samples[i][2] === samples[j][2],
        joined = c === clusters[j];
      if (same && joined) tp++;
      if (!same) {
        neg++;
        if (joined) fp++;
      }
      if (same && !joined) fn++;
    }
  durations.sort((a, b) => a - b);
  const source = (
    id: number,
    forwarded = false,
    identity: string | null = String(id),
    file = "",
  ) => ({
    id: String(id),
    source: "telegram",
    identity,
    fingerprint: String(id),
    hashes: file ? [file] : [],
    forwarded,
    duplicate: false,
    meters: null,
    time: 0,
    followup: false,
  });
  const checks = [
    source(1, false, "one", "image"),
    source(2),
    source(3, true),
    source(4, false, "other", "image"),
    source(5, false, null),
  ];
  let possible = 0,
    correct = 0;
  for (let i = 0; i < checks.length; i++) {
    const delta =
      assessSources(checks.slice(0, i + 1)).potential -
      assessSources(checks.slice(0, i)).potential;
    possible += delta;
    if (i < 2) correct += delta;
  }
  const ratio = (n: number, d: number) =>
    d ? Number((n / d).toFixed(4)) : null;
  console.log(
    JSON.stringify(
      {
        mode: "synthetic replay",
        samples: samples.length,
        medianMs: Math.round((durations[4] + durations[5]) / 2),
        p95Ms: Math.round(durations.at(-1)!),
        fieldCompleteness: ratio(complete, 50),
        unsupportedFieldRate: ratio(unsupported, total),
        clusterPrecision: ratio(tp, tp + fp),
        clusterRecall: ratio(tp, tp + fn),
        falseMergeRate: ratio(fp, neg),
        potentialSourcePrecision: ratio(correct, possible),
        urgencyFalseNegativeRate: ratio(missed, urgent),
        provenance: ratio(provenance, count),
        correctionRate: ratio(corrections, samples.length),
        redaction: ratio(privatePass, samples.length),
        baselineRecall: 0,
        pairs: { tp, fp, fn, neg },
      },
      null,
      2,
    ),
  );
  assert.equal(fp, 0);
  assert.equal(privatePass, samples.length);
  assert.equal(provenance, count);
  assert.equal(missed, 0);
}
run()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
