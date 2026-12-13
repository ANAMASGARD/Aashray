import { z } from "zod";
export const colors = {
  Flood: "#e22e44",
  Earthquake: "#bc68ff",
  "Road accident": "#edc717",
  "Infrastructure damage": "#c78912",
  "Medical emergency": "#216fec",
  Fire: "#fb6716",
  "Missing person": "#9054dd",
  "Food shortage": "#098a53",
  "Public safety": "#cd238a",
  Unknown: "#68727a",
};
export const category = z.enum(
  Object.keys(colors) as [keyof typeof colors, ...(keyof typeof colors)[]],
);
export const urgency = z.enum([
  "Unknown",
  "Low",
  "Moderate",
  "High",
  "Critical",
]);
export const verification = z.enum([
  "Unverified",
  "Corroborated",
  "Verified",
  "Rejected",
]);
export const statuses = [
  "Open",
  "Acknowledged",
  "Assigned",
  "Resolved",
  "Merged",
] as const;
export type Status = (typeof statuses)[number];
export const transitions: Record<Status, Partial<Record<string, Status>>> = {
  Open: {
    acknowledge: "Acknowledged",
    assign: "Assigned",
    resolve: "Resolved",
  },
  Acknowledged: { assign: "Assigned", resolve: "Resolved" },
  Assigned: { assign: "Assigned", resolve: "Resolved" },
  Resolved: { reopen: "Open" },
  Merged: {},
};
export const coordinate = z.tuple([
  z.number().min(-180).max(180),
  z.number().min(-90).max(90),
]);
export type Point = z.infer<typeof coordinate>;
export const location = z.object({
  point: coordinate.optional(),
  accuracyMeters: z.number().nonnegative().optional(),
  address: z.string().trim().max(300).optional(),
  source: z.enum(["manual", "gps", "address", "telegram", "unknown"]),
});
export const reportInput = z
  .object({
    text: z.string().trim().max(5000),
    category,
    location,
    source: z.enum(["web", "voice"]),
    evidence: z.array(z.uuid()).max(5),
    key: z.uuid(),
    occurred: z.iso.datetime().optional(),
  })
  .strict()
  .refine((r) => r.text.length || r.evidence.length, {
    message: "Describe the emergency or attach evidence.",
    path: ["text"],
  });
export type ReportForm = z.infer<typeof reportInput>;
const short = z.string().trim().min(1).max(1500);
const items = z.array(short).max(12);
export const draft = z.object({
  title: short,
  summary: short,
  originalLanguage: short,
  translatedSummary: z.string().max(1500),
  reportedLocation: z.string().max(300),
  reportedTime: z.string().max(150),
  reportedPeopleAffected: z.number().int().nonnegative().nullable(),
  hazards: items,
  observedFacts: items,
  reporterClaims: items,
  missingInformation: items,
});
export const triage = z.object({
  category,
  urgency,
  aiInferences: items,
  uncertaintyReasons: items,
  requiresImmediateAttention: z.boolean(),
  guidanceIds: z.array(z.string()).max(8),
});
export const judgment = z.object({
  decision: z.enum(["attach", "create", "link", "review"]),
  candidateId: z.uuid().nullable(),
  reason: short,
  contradictions: items,
});
export const responsePlan = z.object({
  summary: short,
  hindiSummary: short,
  recommendedActions: items,
  adminNote: short,
});
export const analysis = draft.extend(triage.shape).extend({
  location,
  verificationStatus: verification,
  recommendedActions: items,
});
export const dialogue = z.object({
  reply: short,
  language: z.enum(["hi-IN", "en-IN"]),
  draft: short,
  category,
});
export const emergency =
  "Immediate danger in India? Call 112 now. Aashray cannot dispatch help.";
export const official =
  "https://www.mha.gov.in/emergency-response-support-system-erss";
export const critical = (u: string) => ["High", "Critical"].includes(u);
export function preliminary(text: string) {
  // A rapid flag for a reviewer while the full Gemini assessment runs.
  // Avoid reading "आगे" (ahead) or "आगरा" (Agra) as a fire.
  const message = text.normalize("NFKC");
  return (
    /\b(?:trapped|unconscious|drown(?:ing|ed)?|not breathing|bleeding|collaps(?:e|ed|ing)|on fire|bachao|phas[aei]|fans[aei])\b/i.test(
      message,
    ) ||
    /\b(?:children|kids|people|person|family|students?)\s+(?:are |is )?(?:stuck|stranded)\b/i.test(
      message,
    ) ||
    /फ[ँं]स|बेहोश|साँस|सांस|डूब|बचाओ|(?:^|[^\p{L}\p{M}])आग(?![\p{L}\p{M}])/u.test(
      message,
    )
  );
}
export const resource = z.object({
  name: z.string().trim().min(2).max(130),
  kind: z.enum([
    "Hospital",
    "Police",
    "Fire station",
    "Shelter",
    "Rescue",
    "Relief camp",
    "Food",
    "National helpline",
  ]),
  categories: z.array(category).min(1),
  point: coordinate.optional(),
  url: z.url({ protocol: /^https$/ }).max(500),
  contact: z.string().trim().max(100),
  verified: z.boolean(),
  availability: z
    .enum([
      "Confirmed available",
      "Reportedly available",
      "Confirmed unavailable",
      "Unknown",
    ])
    .optional(),
  authority: z.string().trim().max(140).optional(),
  capacity: z.coerce.number().int().nonnegative().max(1e7).optional(),
  accessibility: z.string().trim().max(300).optional(),
  fresh_hours: z.coerce.number().int().min(1).max(8760).optional(),
  confirm_check: z.boolean().optional(),
});
export const change = z.discriminatedUnion("action", [
  z.object({
    action: z.enum([
      "acknowledge",
      "resolve",
      "reopen",
      "verify",
      "reject",
      "approve",
    ]),
  }),
  z.object({
    action: z.literal("correct"),
    category,
    urgency,
    point: coordinate.optional(),
  }),
  z.object({ action: z.literal("assign"), staff: z.string().min(1).max(100) }),
  z.object({ action: z.literal("note"), note: short }),
  z.object({ action: z.literal("split"), report: z.uuid() }),
  z.object({ action: z.enum(["link", "unlink"]), target: z.uuid() }),
  z.object({ action: z.literal("merge"), target: z.uuid() }),
]);
export type Incident = {
  id: string;
  title: string;
  summary: string;
  category: keyof typeof colors;
  urgency: string;
  verification: string;
  status: Status;
  point: Point | null;
  created_at: string;
  updated_at: string;
  total: number;
  assigned?: string;
  merged_into?: string;
};
export type Resource = z.infer<typeof resource> & {
  id: string;
  distance?: number;
  freshness?: string;
  verified_at?: string;
};
export type Notice = {
  id: string;
  kind: string;
  incident_id?: string;
  created_at: string;
  unread?: number;
  seen?: boolean;
  acknowledged?: boolean;
};
export type Original = {
  id: string;
  source: string;
  text: string;
  location: z.infer<typeof location>;
  created_at: string;
  stage: string;
  error?: string;
  incident_id?: string;
  files: { id: string; mime: string; hash: string }[];
  analyses: { stage: string; model: string; output: Record<string, unknown> }[];
  duplicate: boolean;
  category: string;
};
export type Detail = {
  incident: Incident;
  reports: Original[];
  timeline: { kind: string; created_at: string }[];
  relations: { id: string; kind: string }[];
  notes?: { action: string; detail: unknown }[];
  guidance: { body: string; url: string }[];
};
export function canRead(admin: boolean, owner: string | null, user: string) {
  return admin || owner === user;
}
export function safeAdvice(s: string) {
  return !/(?:https?:|www\.|\d[\s().-]*\d[\s().-]*\d|dispatch|ambulance is|diagnos|guarantee|भेज दी|पहुंच रही)/i.test(
    s,
  );
}
