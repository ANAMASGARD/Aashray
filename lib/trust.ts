import { z } from "zod";
import { location } from "./domain";

export const claimReview = z
  .object({
    claim: z.uuid(),
    status: z.enum([
      "Verified",
      "Corrected",
      "Contradicted",
      "Supported",
      "Unknown",
    ]),
    reason: z.string().trim().min(2).max(500),
    correction: z.string().trim().max(1500).optional(),
    related: z.uuid().optional(),
  })
  .strict()
  .refine((x) => x.status !== "Corrected" || !!x.correction)
  .refine((x) => x.status !== "Supported" || !!x.related);
export const questionOptions = [
  "Can you confirm whether the road is blocked?",
  "Can you confirm the location?",
  "Is the water still rising?",
  "How many people are affected?",
  "When was the photo taken?",
  "Can you provide an update?",
] as const;
export const question = z
  .object({ report: z.uuid(), question: z.string().trim().min(3).max(400) })
  .strict();
export const followup = z
  .object({
    parent: z.uuid(),
    request: z.uuid().optional(),
    key: z.uuid(),
    text: z.string().trim().max(5000),
    evidence: z.array(z.uuid()).max(5),
    location,
  })
  .strict()
  .refine(
    (x) =>
      x.text || x.evidence.length || x.location.point || x.location.address,
  );
export const handoffStates = [
  "Packet prepared",
  "Handoff initiated",
  "Delivery confirmed",
  "Authority acknowledgment confirmed",
  "Responder assignment confirmed",
] as const;
export const handoff = z
  .object({
    state: z.enum(handoffStates),
    reference: z.string().trim().min(4).max(500),
  })
  .strict();

export const fact = z.object({
  id: z.uuid(),
  report_id: z.uuid(),
  field: z.string(),
  value: z.string(),
  classification: z.string(),
  origin: z.object({
    channel: z.string(),
    submitted: z.string(),
    observed: z.string().nullable(),
    location,
    model: z.string().nullable(),
    version: z.number().nullable(),
    message: z.string().nullable(),
  }),
  evidence: z.array(
    z.object({ id: z.uuid(), mime: z.string(), sha256: z.string() }),
  ),
  status: z.string(),
  correction: z.string().nullable(),
  reason: z.string().nullable(),
  reviewer: z.string().nullable(),
  reviewed_at: z.string().nullable(),
  related: z.string().nullable(),
});
export type Fact = z.infer<typeof fact>;
export type Clarification = {
  id: string;
  report_id: string;
  question: string;
  created_at: string;
  delivery: string;
  responses: { id: string; text: string; created_at: string }[];
};
export type Candidate = {
  id: string;
  category: string;
  meters: number;
  minutes: number;
  similarity: number | null;
  lexical: number;
  eligible: boolean;
  identity: boolean;
  media: boolean;
  text: boolean;
  compatible: boolean;
};
export type Fusion = {
  report_id: string;
  decision: string;
  reason: string;
  inputs: {
    candidates: Candidate[];
    proposal?: {
      decision: string;
      candidateId: string | null;
      reason: string;
      contradictions: string[];
    };
    duplicate: boolean;
    forwarded: boolean;
    model?: string;
    location: string;
  };
};
export type Source = {
  id: string;
  source: string;
  identity: string | null;
  fingerprint: string;
  hashes: string[];
  forwarded: boolean;
  duplicate: boolean;
  meters: number | null;
  time: number;
  followup: boolean;
};
export function assessSources(sources: Source[]) {
  const identities = new Set<string>(),
    hashes = new Set<string>(),
    texts = new Set<string>(),
    potential = new Set<string>(),
    channels = new Set<string>();
  let repeats = 0,
    copies = 0,
    forwarded = 0,
    located = 0,
    span = 0;
  for (const r of sources) {
    channels.add(r.source);
    if (r.identity) identities.add(r.identity);
    const repeated =
      r.hashes.some((h) => hashes.has(h)) ||
      texts.has(r.fingerprint) ||
      r.forwarded ||
      r.duplicate;
    if (repeated) repeats++;
    if (r.forwarded) forwarded++;
    if (!r.followup && !repeated && r.identity) potential.add(r.identity);
    for (const h of r.hashes) {
      if (hashes.has(h)) copies++;
      hashes.add(h);
    }
    texts.add(r.fingerprint);
    if (r.meters !== null) {
      located++;
      span = Math.max(span, r.meters);
    }
  }
  const times = sources.map((s) => s.time);
  return {
    reports: sources.filter((r) => !r.followup).length,
    submissions: sources.length,
    identities: identities.size,
    channels: [...channels],
    potential: potential.size,
    independence: "Unknown",
    repeats,
    copies,
    forwarded,
    unique: hashes.size,
    located,
    meters: located ? Math.round(span) : null,
    minutes: times.length
      ? Math.round((Math.max(...times) - Math.min(...times)) / 60)
      : 0,
  };
}
export type Dossier = {
  facts: Fact[];
  checks: Fusion[];
  trust: ReturnType<typeof assessSources> | null;
  requests: Clarification[];
  handoffs: { state: string; created_at: string; reference?: string }[];
  shares: {
    id: string;
    expires_at: string;
    recipient: string;
    revoked_at: string | null;
  }[];
};
