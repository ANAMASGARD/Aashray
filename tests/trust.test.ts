import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import { sql } from "drizzle-orm";
import { Api } from "grammy";
import { one, rows } from "@/server/store";
import { submit } from "@/server/intake";
import { correlate } from "@/server/pipeline";
import { receive } from "@/server/telegram";
import { deliver } from "@/server/delivery";
import { dossier, coordinateCase } from "@/server/dossier";
import { prepare, openPacket } from "@/server/packets";
import { saveResource, update } from "@/server/incidents";
import { directory } from "@/server/search";
import { assessSources, claimReview, handoffStates } from "@/lib/trust";
import { hash } from "@/server/media";
import { recipients } from "@/lib/packet";

it("separates identity, repeated evidence, untraceable sources and forward counts", () => {
  const source = {
    id: "a",
    hashes: ["same-file"],
    source: "telegram",
    identity: "one",
    fingerprint: "one",
    duplicate: false,
    forwarded: false,
    meters: null,
    time: 50,
    followup: false,
  };
  expect(
    assessSources([
      source,
      {
        ...source,
        id: "b",
        fingerprint: "two",
        identity: "two",
        forwarded: true,
      },
      {
        ...source,
        id: "c",
        hashes: [],
        fingerprint: "different",
        identity: null,
      },
    ]),
  ).toMatchObject({
    potential: 1,
    independence: "Unknown",
    reports: 3,
    repeats: 1,
    identities: 2,
    copies: 1,
    forwarded: 1,
  });
  expect(
    claimReview.safeParse({
      claim: crypto.randomUUID(),
      status: "Corrected",
      reason: "conflicting",
    }).success,
  ).toBe(false);
});
const url = process.env.TEST_DATABASE_URL;
describe.skipIf(!url)("disposable trust ledger", () => {
  const admin = { id: "ops-" + crypto.randomUUID(), admin: true },
    citizen = { id: "owner-" + crypto.randomUUID(), admin: false },
    other = { id: "other-" + crypto.randomUUID(), admin: false };
  const chat = -Math.floor(Math.random() * 1e9) - 10;
  const input = {
    text: "Private name 123456789",
    category: "Flood" as const,
    evidence: [],
    key: crypto.randomUUID(),
    source: "web" as const,
    location: {
      point: [77.23, 28.654] as [number, number],
      address: "Private home",
      source: "gps" as const,
    },
  };
  let report: string, id: string;
  beforeAll(async () => {
    if (
      !url ||
      !/^postgres(ql)?:\/\/[^/]*@127\.0\.0\.1:\d+\/aashray_test$/.test(url)
    )
      throw Error("disposable local database required");
    vi.stubEnv("DATABASE_URL", url);
    vi.stubEnv("GOOGLE_API_KEY", "");
    vi.stubEnv("TELEGRAM_ALLOWED_CHAT_IDS", String(chat));
    vi.stubEnv("TELEGRAM_ADMIN_CHAT_ID", "");
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "fixture");
    for (const a of [admin, citizen, other])
      await rows(
        sql`insert into users(id,created_at,updated_at) values(${a.id},now(),now())`,
      );
    report = (await submit(input, citizen.id)).id!;
    await correlate(report);
    id = (
      await one<{ incident_id: string }>(
        sql`select incident_id from incident_reports where report_id=${report}`,
      )
    ).incident_id;
  });
  afterAll(() => vi.unstubAllEnvs());
  it("preserves conflicting reviews and restricts supporting information", async () => {
    const fact = (await dossier(admin, id)).facts.find(
      (x) => x.field === "Original statement",
    )!;
    for (const status of ["Contradicted", "Corrected"]) {
      const review = {
        claim: fact.id,
        reason: "Private reviewer rationale",
        correction: "Corrected claim",
        status,
      };
      await expect(
        coordinateCase(citizen, id, "review", review),
      ).rejects.toThrow();
      await coordinateCase(admin, id, "review", review);
    }
    expect(
      await rows(sql`select id from claim_reviews where claim_id=${fact.id}`),
    ).toHaveLength(2);
    expect(
      (await dossier(citizen, id)).facts.find((f) => f.id === fact.id),
    ).toMatchObject({
      value: input.text,
      status: "Corrected",
      reviewer: null,
      correction: null,
    });
    await expect(dossier(other, id)).rejects.toThrow();
  });
  it("requires scope, preview, consent and exact approved fields, then enforces expiry and revocation", async () => {
    const options = {
      report,
      recipient: recipients[2],
      details: false,
      location: "hidden",
      manifest: false,
      hours: 1,
      includeContact: false,
      contact: "Secret contact",
    };
    await expect(prepare(other, id, "preview", options)).rejects.toThrow();
    const preview = await prepare(citizen, id, "preview", options);
    if (!("digest" in preview)) throw Error();
    for (const hidden of [
      report,
      citizen.id,
      input.text,
      "Private",
      "Secret contact",
      "28.654",
      "Corrected claim",
    ])
      expect(JSON.stringify(preview)).not.toContain(hidden);
    const approve = { consent: true, digest: preview.digest, options };
    await expect(
      prepare(citizen, id, "share", { ...approve, consent: false }),
    ).rejects.toThrow();
    await expect(
      prepare(citizen, id, "share", {
        ...approve,
        options: { ...options, location: "exact" },
      }),
    ).rejects.toThrow();
    await prepare(citizen, id, "packet", approve);
    const snapshot = await prepare(citizen, id, "share", approve);
    if (!("token" in snapshot)) throw Error();
    const { token, id: share } = snapshot;
    expect(
      (await one(sql`select token_hash from incident_shares where id=${share}`))
        .token_hash,
    ).toBe(hash(token));
    expect((await openPacket({ token })).text).toContain("बाढ़");
    await expect(prepare(other, id, "revoke", { share })).rejects.toThrow();
    await rows(
      sql`update incident_shares set expires_at=now()-interval '1 hour' where id=${share}`,
    );
    await expect(openPacket({ token })).rejects.toThrow();
    await prepare(citizen, id, "revoke", { share });
    await expect(openPacket({ token })).rejects.toThrow();
    const record = (state: string, actor = admin) =>
      coordinateCase(actor, id, "handoff", {
        state,
        reference: "Synthetic reference",
      });
    await expect(record(handoffStates[4])).rejects.toThrow();
    await record(handoffStates[1], citizen);
    await expect(record(handoffStates[2], citizen)).rejects.toThrow();
    for (const s of handoffStates.slice(2)) await record(s);
    expect((await dossier(admin, id)).handoffs).toHaveLength(5);
  });
  it("rejects a linked reporter's attempt to export another original", async () => {
    const r = (
      await submit(
        { ...input, key: crypto.randomUUID(), text: "Different private text" },
        other.id,
      )
    ).id!;
    await correlate(r);
    const i = await one<{ incident_id: string }>(
      sql`select incident_id from incident_reports where report_id=${r}`,
    );
    await update(admin, i.incident_id, { action: "merge", target: id });
    await expect(
      prepare(citizen, id, "preview", {
        report: r,
        recipient: recipients[1],
        details: true,
        location: "exact",
        manifest: true,
        hours: 24,
        includeContact: false,
        contact: "",
      }),
    ).rejects.toThrow();
    expect(JSON.stringify(await dossier(citizen, id))).not.toContain(
      "Different private text",
    );
  });
  it("binds a Telegram clarification to its chat, original sender and reply message", async () => {
    const sender = 99;
    const message = {
      from: { id: sender, is_bot: false },
      message_id: 1,
      chat: { type: "group", id: chat },
      text: "Synthetic exercise",
    };
    await receive({ message, update_id: chat });
    const r = await one<{ id: string }>(
      sql`select id from reports where chat=${String(chat)}`,
    );
    await correlate(r.id);
    const incident = (
      await one<{ incident_id: string }>(
        sql`select incident_id from incident_reports where report_id=${r.id}`,
      )
    ).incident_id;
    await expect(
      coordinateCase(admin, incident, "questions", {
        report: r.id,
        question: "Private name?",
      }),
    ).rejects.toThrow();
    await coordinateCase(admin, incident, "questions", {
      report: r.id,
      question: "Can you provide an update?",
    });
    const prompt = (await dossier(admin, incident)).requests[0];
    const spy = vi
      .spyOn(Api.prototype, "sendMessage")
      .mockResolvedValue({ message_id: 333 } as never);
    try {
      await deliver(
        (
          await one<{ id: string }>(
            sql`select id from outbox_events where key=${"ask:" + prompt.id}`,
          )
        ).id,
      );
    } finally {
      spy.mockRestore();
    }
    for (const uid of [100, 99])
      await receive({
        update_id: chat - uid,
        message: {
          ...message,
          text: "Follow-up",
          from: { id: uid, is_bot: false },
          message_id: uid,
          reply_to_message: { message_id: 333 },
        },
      });
    const replies = (await dossier(admin, incident)).requests[0].responses;
    expect(replies).toHaveLength(1);
    await correlate(replies[0].id);
    expect((await dossier(admin, incident)).checks[0].decision).toBe(
      "Follow-up",
    );
  });
  it("expires availability independently of published directory status", async () => {
    const item = await saveResource(admin, {
      name: admin.id,
      kind: "Shelter",
      categories: ["Flood"],
      contact: "",
      verified: true,
      url: "https://example.org",
      authority: "Synthetic operator",
      confirm_check: true,
      availability: "Confirmed available",
      fresh_hours: 1,
    });
    await rows(
      sql`update resources set verified_at=now()-interval '2 hours' where id=${item.id}`,
    );
    expect(
      (await directory("Flood")).find((x) => x.id === item.id)?.freshness,
    ).toBe("Stale");
  });
});
