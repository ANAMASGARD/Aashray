import { createHmac, randomBytes } from "node:crypto";
import { it, expect, vi } from "vitest";
import type { NextRequest } from "next/server";
import { POST } from "@/app/api/webhooks/clerk/route";
import { sql } from "drizzle-orm";
import { rows } from "@/server/store";

vi.mock("@/db", async () => {
  // Compile the actual Neon batch, then run its SQL in an isolated local PG transaction.
  const { drizzle } = await import("drizzle-orm/neon-http");
  const { Client } = await import("pg");
  const db = drizzle(process.env.TEST_DATABASE_URL!);
  const batch = async (
    queries: {
      _prepare: () => { getQuery: () => { sql: string; params: unknown[] } };
    }[],
  ) => {
    const c = new Client({ connectionString: process.env.TEST_DATABASE_URL });
    await c.connect();
    try {
      await c.query("begin");
      for (const q of queries) {
        const plan = q._prepare().getQuery();
        await c.query(plan.sql, plan.params);
      }
      await c.query("commit");
    } finally {
      await c.end();
    }
  };
  return { db: Object.assign(db, { batch }) };
});
it.skipIf(!process.env.TEST_DATABASE_URL)(
  "verifies Clerk signatures, rejects stale profiles and protects deletion",
  async () => {
    const url = process.env.TEST_DATABASE_URL!;
    if (!/^postgres(ql)?:\/\/[^/]*@127\.0\.0\.1:\d+\/aashray_test$/.test(url))
      throw Error("Requires local test database");
    vi.stubEnv("DATABASE_URL", url);
    const key = randomBytes(24),
      id = "clerk_" + crypto.randomUUID();
    vi.stubEnv(
      "CLERK_WEBHOOK_SIGNING_SECRET",
      "whsec_" + key.toString("base64"),
    );
    const send = (type: string, time: number, ok = true) => {
      const body = JSON.stringify({
        type,
        object: "event",
        data: {
          id,
          first_name: "v" + time,
          email_addresses: [],
          created_at: 10000,
          updated_at: time,
        },
      });
      const t = Math.floor(Date.now() / 1000).toString();
      const sig = createHmac("sha256", key)
        .update("test." + t + "." + body)
        .digest("base64");
      return POST(
        new Request("http://localhost/api/webhooks/clerk", {
          method: "POST",
          body,
          headers: {
            "svix-id": "test",
            "svix-timestamp": t,
            "svix-signature": "v1," + (ok ? sig : "bad"),
          },
        }) as NextRequest,
      );
    };
    expect((await send("user.created", 11000, false)).status).toBe(400);
    for (const [type, time] of [
      ["user.created", 11000],
      ["user.updated", 13000],
      ["user.updated", 12000],
    ] as const)
      expect((await send(type, time)).status).toBe(204);
    expect(
      (await rows(sql`select first_name from users where id=${id}`))[0]
        .first_name,
    ).toBe("v13000");
    await send("user.deleted", 14000);
    await send("user.created", 15000);
    expect(await rows(sql`select id from users where id=${id}`)).toHaveLength(
      0,
    );
    expect(
      await rows(sql`select id from deleted_clerk_users where id=${id}`),
    ).toHaveLength(1);
    vi.unstubAllEnvs();
  },
);
