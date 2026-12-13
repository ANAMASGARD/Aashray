import { z } from "zod";
import { category } from "@/lib/domain";
export class Fault extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export function need(key: string) {
  const v = z.string().trim().min(1).safeParse(process.env[key]);
  if (!v.success)
    throw new Fault(503, "Configure " + key + " to use this feature.");
  return v.data;
}
export function settings() {
  const result = z
    .object({
      GEMINI_MODEL: z.string().default("gemini-3.5-flash-lite"),
      GEMINI_FAST_MODEL: z.string().default("gemini-3.5-flash-lite"),
      GEMINI_EMBEDDING_MODEL: z
        .literal("gemini-embedding-2")
        .default("gemini-embedding-2"),
      GEMINI_EMBEDDING_DIMENSIONS: z.coerce
        .number()
        .pipe(z.literal(768))
        .default(768),
      INCIDENT_MATCH_RADIUS_METERS: z.coerce
        .number()
        .positive()
        .max(10000)
        .default(500),
      INCIDENT_MATCH_WINDOW_MINUTES: z.coerce
        .number()
        .positive()
        .max(1440)
        .default(120),
      INCIDENT_SIMILARITY_THRESHOLD: z.coerce
        .number()
        .min(0)
        .max(1)
        .default(0.83),
    })
    .safeParse(process.env);
  if (!result.success)
    throw new Fault(
      503,
      "Invalid configuration for " + result.error.issues[0].path[0].toString(),
    );
  return result.data;
}
export function thresholds(c: z.infer<typeof category>) {
  const e = settings(),
    road = c === "Road accident";
  return {
    radius: e.INCIDENT_MATCH_RADIUS_METERS * (road ? 0.25 : 1),
    minutes: e.INCIDENT_MATCH_WINDOW_MINUTES * (road ? 0.5 : 1),
    similarity: Math.min(
      1,
      e.INCIDENT_SIMILARITY_THRESHOLD + (road ? 0.04 : 0),
    ),
  };
}
export function diagnostics() {
  const groups = {
    Clerk: [
      "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY",
      "CLERK_SECRET_KEY",
      "CLERK_WEBHOOK_SIGNING_SECRET",
    ],
    Neon: ["DATABASE_URL"],
    Gemini: ["GOOGLE_API_KEY"],
    Gnani: ["GNANI_API_KEY"],
    Mapbox: ["NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN", "MAPBOX_SERVER_ACCESS_TOKEN"],
    Blob: ["BLOB_READ_WRITE_TOKEN"],
    Telegram: [
      "TELEGRAM_BOT_TOKEN",
      "TELEGRAM_WEBHOOK_SECRET",
      "TELEGRAM_ALLOWED_CHAT_IDS",
      "TELEGRAM_ADMIN_CHAT_ID",
    ],
    Recovery: ["CRON_SECRET"],
  };
  return Object.entries(groups).map(([service, keys]) => ({
    service,
    missing: keys.filter((k) => !process.env[k]?.trim()),
  }));
}
export function csv(key: string) {
  return (process.env[key] || "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
}
