import { it, expect } from "vitest";
import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { embed } from "@/server/agents";
import { rows } from "@/server/store";
import { sql } from "drizzle-orm";
import { Api } from "grammy";
import { list } from "@vercel/blob";
import { speak, transcribe } from "@/server/speech";
import { readFile } from "node:fs/promises";
// Next skips .env.local in test mode. Only opt-in provider checks may load it.
if (process.env.LIVE_TEST === "1" && existsSync(".env.local")) {
  loadEnvFile(".env.local");
}
const live = (name: string) =>
  it.skipIf(process.env.LIVE_TEST !== "1" || !process.env[name]);
live("DATABASE_URL")("checks database extensions", async () =>
  expect(
    await rows(
      sql`select extname from pg_extension where extname in ('postgis','vector')`,
    ),
  ).toHaveLength(2),
);
live("GOOGLE_API_KEY")("embeds synthetic text", async () =>
  expect(await embed("A test sentence.")).toHaveLength(768),
);
live("TELEGRAM_BOT_TOKEN")("checks bot identity only", async () =>
  expect((await new Api(process.env.TELEGRAM_BOT_TOKEN!).getMe()).is_bot).toBe(
    true,
  ),
);
live("BLOB_READ_WRITE_TOKEN")("reads private store metadata", async () =>
  expect((await list({ limit: 1 })).blobs).toBeDefined(),
);
live("GNANI_API_KEY")("synthesizes speech", async () =>
  expect(
    (await (await speak("This is a speech test.")).arrayBuffer()).byteLength,
  ).toBeGreaterThan(0),
);
live("TEST_AUDIO_PATH")("transcribes supplied file", async () =>
  expect(
    (await transcribe(await readFile(process.env.TEST_AUDIO_PATH!))).text,
  ).toBeTruthy(),
);
