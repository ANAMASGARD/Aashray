import { it, expect, describe, vi, beforeAll, afterAll } from "vitest";
import { sql } from "drizzle-orm";
import { rows, one, transaction, enqueue } from "@/server/store";
import { submit } from "@/server/intake";
import { receive } from "@/server/telegram";
import {
  consolidate,
  assess,
  extract,
  correlate,
  summarize,
} from "@/server/pipeline";
import { candidates, directory, guidance, type Query } from "@/server/search";
import { detail, update, originals, saveResource } from "@/server/incidents";
import { inbox, receipt } from "@/server/events";
import { deliver } from "@/server/delivery";
import { Gemini } from "@google/adk";
import { dialogue } from "@/lib/domain";
import { SessionStore, ask, history } from "@/server/agents";
import { type ReportForm, analysis } from "@/lib/domain";
import { Api } from "grammy";
const url = process.env.TEST_DATABASE_URL;
const owner = "test_" + crypto.randomUUID(),
  admin = { id: owner, admin: true },
  user = { id: owner, admin: false };
const form: ReportForm = {
  source: "voice",
  key: crypto.randomUUID(),
  category: "Flood",
  text: "Flood trapped " + owner,
  evidence: [],
  location: { point: [77 + Math.random(), 23], source: "manual" },
};
describe.skipIf(!url)("isolated postgres", () => {
  beforeAll(async () => {
    if (
      !url ||
      !/^postgres(ql)?:\/\/[^/]*@127\.0\.0\.1:\d+\/aashray_test$/.test(url)
    )
      throw Error("Requires local aashray_test");
    vi.stubEnv("DATABASE_URL", url);
    vi.stubEnv("GOOGLE_API_KEY", "");
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "test");
    vi.stubEnv("TELEGRAM_ADMIN_CHAT_ID", "");
    await rows(
      sql`insert into users(id,created_at,updated_at) values(${owner},now(),now())`,
    );
  });
  afterAll(() => vi.unstubAllEnvs());
  it("saves, retries, isolates owners, records human review and status", async () => {
    const [first, replay] = await Promise.all([
      submit(form, owner),
      submit(form, owner),
    ]);
    expect(first.id).toBe(replay.id);
    const id = first.id!;
    await extract(id);
    await assess(id);
    await Promise.all([correlate(id), correlate(id)]);
    await summarize(id);
    const report = (await originals(user, 0, undefined, id))[0];
    expect(report.stage).toBe("Manual review");
    const incident = String(report.incident_id);
    expect((await detail(user, incident, 0)).reports).toHaveLength(1);
    await expect(
      detail({ id: "other", admin: false }, incident, 0),
    ).rejects.toThrow();
    await expect(
      update(user, incident, { action: "verify" }),
    ).rejects.toThrow();
    await update(admin, incident, { action: "verify" });
    await update(admin, incident, { action: "acknowledge" });
    await update(admin, incident, { action: "resolve" });
    expect((await detail(user, incident, 0)).incident).toMatchObject({
      status: "Resolved",
      verification: "Verified",
    });
    const n = (await inbox(user))[0];
    expect(n.kind).toBe("Resolved");
    await receipt(user, Number(n.id), true);
    expect((await inbox(user))[0].acknowledged).toBe(true);
  });
  it("deduplicates Telegram updates and correlates concurrent cross-channel reports", async () => {
    const chat = String(Math.floor(Math.random() * 1e9));
    vi.stubEnv("TELEGRAM_ALLOWED_CHAT_IDS", chat);
    const message = {
      from: { id: 123, is_bot: false },
      chat: { id: Number(chat), type: "private" },
      text: "River water " + owner,
      message_id: 7,
    };
    const update = { message, update_id: Number(chat) };
    await Promise.all([receive(update), receive(update)]);
    const tg = await rows<{ id: string }>(
      sql`select id from reports where chat=${chat}`,
    );
    expect(tg).toHaveLength(1);
    const voice = await submit(
      { ...form, key: crypto.randomUUID(), text: "Voice " + owner },
      owner,
    );
    const q: Query = {
      category: "Flood",
      point: form.location.point,
      summary: "River over bank " + owner,
      vector: [1, ...Array(767).fill(0)],
      occurred: new Date(),
      id: tg[0].id,
    };
    const decision = {
      decision: "create" as const,
      candidateId: null,
      reason: "New event",
      contradictions: [],
    };
    const a = analysis.parse({
      category: "Flood",
      urgency: "Critical",
      location: form.location,
      requiresImmediateAttention: true,
      title: "Flood",
      summary: q.summary,
      originalLanguage: "English",
      translatedSummary: "",
      reportedLocation: "",
      reportedTime: "",
      reportedPeopleAffected: null,
      observedFacts: [],
      reporterClaims: ["Rising water"],
      aiInferences: [],
      hazards: [],
      missingInformation: [],
      uncertaintyReasons: [],
      recommendedActions: [],
      guidanceIds: [],
      verificationStatus: "Unverified",
    });
    const ids = await Promise.all(
      [q.id, voice.id!].map((id) =>
        consolidate(
          { ...q, id },
          { text: q.summary, duplicate: false },
          a,
          decision,
          [],
        ),
      ),
    );
    expect(ids[0]).toBe(ids[1]);
    expect((await candidates(q)).some((c) => c.id === ids[0])).toBe(true);
    const accident = await submit(
      { ...form, key: crypto.randomUUID(), category: "Road accident" },
      owner,
    );
    const other = await consolidate(
      { ...q, category: "Road accident", id: accident.id! },
      { text: "accident", duplicate: false },
      undefined,
      { ...decision, decision: "attach", candidateId: ids[0] },
      [ids[0]],
    );
    expect(other).not.toBe(ids[0]);
    await expectUpdateSplit(ids[0], voice.id!);
  });
  it("persists session state and scopes ADK history", async () => {
    const k = {
      appName: "voice",
      userId: owner,
      sessionId: crypto.randomUUID(),
    };
    await new SessionStore(owner).createSession({ ...k, state: { turn: 2 } });
    expect((await new SessionStore(owner).getSession(k))?.state.turn).toBe(2);
    expect(await new SessionStore(null).getSession(k)).toBeUndefined();
  });
  it("runs a real ADK session with a stubbed Gemini transport", async () => {
    vi.stubEnv("GOOGLE_API_KEY", "fixture");
    const id = crypto.randomUUID();
    const result = {
      draft: "River rising",
      reply: "Where?",
      language: "en-IN",
      category: "Flood",
    };
    const mock = vi
      .spyOn(Gemini.prototype, "generateContentAsync")
      .mockImplementation(async function* () {
        yield {
          content: { role: "model", parts: [{ text: JSON.stringify(result) }] },
        };
      });
    try {
      expect(await ask("intake", dialogue, id, owner, "River rising")).toEqual(
        result,
      );
      expect(await ask("intake", dialogue, id, owner, "Near bridge")).toEqual(
        result,
      );
      expect(await history(owner, id)).toHaveLength(4);
      expect(await history("someone-else", id)).toHaveLength(0);
    } finally {
      mock.mockRestore();
      vi.stubEnv("GOOGLE_API_KEY", "");
    }
  });
  it("stores verified resources and retrieves official guidance", async () => {
    await saveResource(admin, {
      kind: "Shelter",
      name: owner,
      categories: ["Flood"],
      url: "https://example.org/",
      verified: true,
      contact: "",
      point: form.location.point,
    });
    expect(
      (await directory("Flood", form.location.point)).some(
        (x) => x.name === owner,
      ),
    ).toBe(true);
    expect(await guidance("Flood")).toHaveLength(2);
  });
  it("retries a failed Telegram send without losing the notification", async () => {
    const spy = vi
      .spyOn(Api.prototype, "sendMessage")
      .mockRejectedValueOnce(Error("Transient failure"))
      .mockResolvedValue({} as never);
    vi.stubEnv("TELEGRAM_ALLOWED_CHAT_IDS", "4");
    const key = owner + "-retry";
    await transaction((t) =>
      enqueue(t, key, "telegram", null, { chat: "4", text: "fixture" }),
    );
    const job = await one<{ id: string }>(
      sql`select id from outbox_events where key=${key}`,
    );
    expect(await deliver(job.id)).toBe(2);
    await rows(sql`update outbox_events set due=now() where id=${job.id}`);
    expect(await deliver(job.id)).toBe(0);
    expect(
      await rows(
        sql`select ok from notification_deliveries where job=${job.id} order by created_at`,
      ),
    ).toEqual([{ ok: false }, { ok: true }]);
    spy.mockRestore();
  });
  it("claims an outbox item once and records delivery", async () => {
    const spy = vi
      .spyOn(Api.prototype, "sendMessage")
      .mockResolvedValue({} as never);
    vi.stubEnv("TELEGRAM_ALLOWED_CHAT_IDS", "4");
    await transaction((t) =>
      enqueue(t, owner, "telegram", null, { chat: "4", text: "test" }),
    );
    const job = await one<{ id: string }>(
      sql`select id from outbox_events where key=${owner}`,
    );
    await Promise.all([deliver(job.id), deliver(job.id)]);
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });
});
async function expectUpdateSplit(id: string, report: string) {
  const next = await update(admin, id, { action: "split", report });
  expect(next.id).not.toBe(id);
  await update(admin, next.id, { action: "merge", target: id });
  expect((await detail(admin, id, 0)).reports).toHaveLength(2);
}
