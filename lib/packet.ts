import { z } from "zod";
export const disclaimer =
  "Aashray organizes reported emergency information. Emergency services have not been dispatched or confirmed unless an authorized response action is explicitly recorded.";
export const recipients = [
  "Family or trusted contact",
  "NGO or volunteer organization",
  "Government or emergency authority",
  "Other authorized recipient",
] as const;
export const packetOptions = z
  .object({
    report: z.uuid(),
    recipient: z.enum(recipients),
    hours: z.union([z.literal(1), z.literal(6), z.literal(24)]),
    location: z.enum(["hidden", "landmark", "exact"]),
    details: z.boolean(),
    manifest: z.boolean(),
    contact: z.string().trim().max(120),
    includeContact: z.boolean(),
  })
  .strict();
export type Options = z.infer<typeof packetOptions>;
export type Packet = {
  version: number;
  caseId: string;
  category: string;
  recipient: string;
  summary: string;
  hindi: string;
  incidentTime: string;
  reportedAt: string;
  location: string;
  locationSource: string;
  accuracy: string;
  urgency: string;
  status: string;
  verification: string;
  claims: string[];
  observations: string[];
  people: string;
  risks: string[];
  confirmed: string[];
  unknown: string[];
  contradictions: string[];
  evidence: string[];
  nextSteps: string[];
  resources: string[];
  officialResponse: string;
  contact: string;
  disclaimer: string;
  generatedAt?: string;
};
export function packetText(p: Packet) {
  const labels: Record<keyof Packet, string> = {
    version: "Version",
    caseId: "Case ID",
    category: "Category / श्रेणी",
    recipient: "Recipient",
    summary: "Reported situation",
    hindi: "रिपोर्ट का सारांश",
    incidentTime: "Reported incident time",
    reportedAt: "Submitted",
    location: "Location / स्थान",
    locationSource: "Location source",
    accuracy: "Accuracy",
    urgency: "Preliminary urgency / तात्कालिकता",
    status: "Internal status",
    verification: "Incident verification",
    claims: "Reported claims",
    observations: "AI observations · unverified",
    people: "People reportedly affected",
    risks: "Reported risks",
    confirmed: "Human verified",
    unknown: "Unresolved",
    contradictions: "Possible contradictions",
    evidence: "Evidence types · no media",
    nextSteps: "Next steps / अगले कदम",
    resources: "Verified directory · check availability",
    officialResponse: "External response",
    contact: "Approved contact",
    disclaimer: "Important",
    generatedAt: "Generated",
  };
  return [
    "Aashray · आश्रय",
    ...(Object.keys(labels) as (keyof Packet)[]).map(
      (k) =>
        labels[k] +
        " — " +
        (Array.isArray(p[k]) ? p[k].join(" • ") : (p[k] ?? "Preview")),
    ),
  ].join("\n");
}
