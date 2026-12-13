import { expect, it, vi, afterEach } from "vitest";
import {
  analysis,
  reportInput,
  category,
  preliminary,
  critical,
  transitions,
  canRead,
  safeAdvice,
  coordinate,
} from "@/lib/domain";
import { settings, need } from "@/server/config";
import { eligible, type Query, type Match } from "@/server/search";
import { journey } from "@/lib/route";
import { mimeOf, bounded } from "@/server/media";
import { secret, permitted, receive } from "@/server/telegram";
import { schemas, specialist } from "@/server/agents";
import { transcribe, speak } from "@/server/speech";
import { Prisma, Timbre } from "gnani-adk";
import { nearby, needFor } from "@/lib/facilities";
import { databaseUrl } from "@/db/connection";

it("sorts matching services by distance and keeps unverified listings separate", () => {
  expect(needFor("Earthquake")).toBe("homeless_shelter");
  expect(needFor("Road accident")).toBe("hospital");
  expect(needFor("Unknown")).toBeUndefined();
  const listing = (name: string, x: number, ids: string[]) => ({
    properties: { name, mapbox_id: name, poi_category_ids: ids },
    geometry: { coordinates: [x, 28] },
  });
  const matches = nearby(
    "hospital",
    [77, 28],
    [
      listing("Far hospital", 78, ["hospital"]),
      listing("Other", 77.004, ["police_station"]),
      listing("Individual", 77.002, ["hospital_unit", "hospital"]),
      listing("Test hospital", 77.04, ["hospital"]),
      listing("Test hospital", 77.04, ["hospital"]),
      null,
    ],
    [
      {
        id: "unit",
        kind: "Hospital",
        categories: ["Medical emergency"],
        point: [77.01, 28],
        name: "Clinic",
        verified: true,
        contact: "",
        url: "https://example.org",
      },
    ],
  );
  expect(matches.map((x) => x.id)).toEqual(["unit", "Test hospital"]);
  expect(matches[1].url).toBeUndefined();
});
it("ignores Telegram commands addressed to other bots and non-reporting chats", async () => {
  vi.stubEnv("TELEGRAM_ALLOWED_CHAT_IDS", "-1");
  vi.stubEnv("TELEGRAM_BOT_USERNAME", "@AashrayAIBot");
  for (const [id, text] of [
    [-1, "/report@anotherbot testing"],
    [-1, "/unknown"],
    [-2, "/report not allowed"],
  ] as const) {
    await expect(
      receive({
        update_id: 6,
        message: {
          message_id: 45,
          chat: { id, type: "group" },
          from: { id: 7, is_bot: false },
          text,
        },
      }),
    ).resolves.toBeUndefined();
  }
});

it("keeps full TLS verification on both Neon URLs without rewriting local test connections", () => {
  for (const host of ["ep-test.neon.tech", "ep-test-pooler.neon.tech"]) {
    const url = new URL(
      databaseUrl(
        `postgres://${host}/db?sslmode=require&channel_binding=require`,
      ),
    );
    expect(url.searchParams.get("sslmode")).toBe("verify-full");
    expect(url.searchParams.get("channel_binding")).toBe("require");
    expect(databaseUrl(url.href)).toBe(url.href);
  }
  const local = "postgres://127.0.0.1:5432/local?sslmode=disable";
  expect(databaseUrl(local)).toBe(local);
});

it("ignores Telegram group creation without creating a report or sending a reply", async () => {
  await expect(
    receive({
      update_id: 1,
      message: {
        message_id: 1,
        group_chat_created: true,
        chat: { id: -123, type: "group" },
        from: { id: 42, is_bot: false },
      },
    }),
  ).resolves.toBeUndefined();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});
it("requires a claim or evidence, validates GPS and strips no trusted role into intake", () => {
  const r = {
    key: crypto.randomUUID(),
    text: "",
    category: "Flood",
    evidence: [],
    location: { source: "gps", point: [71, 22] },
    source: "web",
  };
  expect(reportInput.safeParse(r).success).toBe(false);
  expect(
    reportInput.safeParse({ ...r, text: "बाढ़", admin: true }).success,
  ).toBe(false);
  expect(reportInput.safeParse({ ...r, text: "बाढ़" }).success).toBe(true);
  expect(coordinate.safeParse([80, -91]).success).toBe(false);
});
it("keeps urgency independent from verification", () => {
  expect(critical("Critical")).toBe(true);
  expect(critical("Unknown")).toBe(false);
  expect(preliminary("दो लोग फंसे हैं")).toBe(true);
  expect(category.safeParse("Flood").success).toBe(true);
  expect(analysis.safeParse({ urgency: "Critical" }).success).toBe(false);
  expect(safeAdvice("Ambulance dispatched")).toBe(false);
});
it("refuses impossible transitions and cross-account reads", () => {
  expect(transitions.Resolved.resolve).toBeUndefined();
  expect(transitions.Open.assign).toBe("Assigned");
  expect(canRead(false, null, "x")).toBe(false);
  expect(canRead(false, "b", "a")).toBe(false);
  expect(canRead(true, null, "a")).toBe(true);
});
it("constrains embedding space and missing variables", () => {
  vi.stubEnv("GEMINI_EMBEDDING_DIMENSIONS", "250");
  expect(settings).toThrow(/DIMENSIONS/);
  expect(() => need("MISSING_TEST_VALUE")).toThrow(/MISSING_TEST_VALUE/);
});
it("separates a road accident from flood and rejects far or stale candidates", () => {
  const q: Query = {
    point: [77, 23],
    category: "Flood",
    id: "1",
    occurred: new Date(),
    vector: null,
    summary: "Rising river",
  };
  const m: Match = {
    ...q,
    meters: 30,
    repeated: false,
    lexical: 0,
    similarity: 0.92,
  };
  expect(eligible(q, m)).toBe(true);
  expect(eligible(q, { ...m, category: "Road accident" })).toBe(false);
  expect(eligible(q, { ...m, meters: 9000 })).toBe(false);
  expect(eligible({ ...q, point: undefined }, m)).toBe(false);
  expect(eligible(q, { ...m, occurred: new Date(0) })).toBe(false);
});
it("interpolates a journey along road coordinates", () => {
  const point = journey([
    [77, 23],
    [77.01, 23],
    [77.02, 23],
  ]);
  expect(point(0.5).point[0]).toBeCloseTo(77.01, 4);
  expect(point(1).heading).toBeCloseTo(90, 0);
});
it("checks webhook secrets and chat separation", () => {
  vi.stubEnv("TELEGRAM_ALLOWED_CHAT_IDS", "-7,9");
  vi.stubEnv("TELEGRAM_ADMIN_CHAT_ID", "9");
  expect(permitted("9")).toBe(false);
  expect(permitted("-7")).toBe(true);
  expect(() => secret("abs", "abc")).toThrow();
  expect(() => secret(null, "abc")).toThrow();
  expect(() => secret("abc", "abc")).not.toThrow();
});
it("checks file signatures and byte budget", async () => {
  expect(() => mimeOf(Buffer.from("<svg>"))).toThrow();
  expect(mimeOf(Buffer.from("OggS1234"))).toBe("audio/ogg");
  await expect(bounded(new Blob(["four"]).stream(), 3)).rejects.toThrow();
});
it("constructs the four real ADK agents and schemas", () => {
  for (const name of Object.keys(schemas) as (keyof typeof schemas)[]) {
    const agent = specialist(name, schemas[name]);
    expect(agent.name).toBe(name);
    expect(agent.outputSchema).toBeTruthy();
  }
});
it("uses Prisma and Timbre independently", async () => {
  vi.stubEnv("GNANI_API_KEY", "fixture");
  const stt = vi.spyOn(Prisma.prototype, "transcribe").mockResolvedValue({
    text: "Flood",
    language: "en-IN",
    truncated: false,
    requestId: undefined,
  });
  const tts = vi
    .spyOn(Timbre.prototype, "stream")
    .mockResolvedValue(new Blob(["abc"]).stream());
  expect((await transcribe(Buffer.from("OggS"))).text).toBe("Flood");
  expect(stt.mock.calls[0][1].model).toBe("prisma-v3.0");
  expect(await (await speak("test")).text()).toBe("abc");
  expect(tts.mock.calls[0][1].model).toBe("timbre-v3.0");
});

it.each([
  "Children are stuck near school",
  "बच्चे फँसे हैं",
  "Bachao, paani badh raha hai",
  "घर में आग है",
])("flags a preliminary report for human review: %s", (text) => {
  expect(preliminary(text)).toBe(true);
});

it.each(["आगे स्कूल है", "आगरा में स्कूल", "Students are studying"])(
  "ignores unrelated substrings in %s",
  (text) => {
    expect(preliminary(text)).toBe(false);
  },
);

it("excludes a currently unavailable facility even when a second listing repeats it", () => {
  const hospital = {
    id: "h",
    kind: "Hospital" as const,
    name: "Example Hospital",
    point: [77, 28] as [number, number],
    verified: true,
    freshness: "Confirmed unavailable",
    url: "https://example.org",
    contact: "",
    categories: [],
  };
  const raw = {
    geometry: { coordinates: [77, 28] },
    properties: {
      name: hospital.name,
      mapbox_id: "map",
      poi_category_ids: ["hospital"],
    },
  };
  expect(nearby("hospital", [77, 28], [raw], [hospital])).toEqual([]);
  expect(
    nearby(
      "hospital",
      [77, 28],
      [raw],
      [{ ...hospital, freshness: "Stale" }],
    )[0].freshness,
  ).toBe("Stale");
});
it("samples routes by distance across repeated points and handles stationary vehicles", () => {
  const sample = journey([
    [77, 0],
    [77, 0],
    [77.01, 0],
    [77.01, 0],
    [77.04, 0],
  ]);
  expect(sample(-1).point).toEqual([77, 0]);
  expect(sample(0.5).point[0]).toBeCloseTo(77.02, 5);
  expect(sample(1.2).point).toEqual([77.04, 0]);
  expect(
    journey([
      [77, 0],
      [77, 0],
    ])(0.4),
  ).toEqual({ point: [77, 0], heading: 0 });
});
