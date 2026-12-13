import { test, expect } from "@playwright/test";
import { Client } from "pg";

test("Telegram group command runs the four Gemini agents and delivers private alerts", async ({
  request,
  baseURL,
}) => {
  test.skip(
    process.env.LIVE_AGENT_TEST !== "1" || !process.env.TEST_DATABASE_URL,
  );
  test.setTimeout(180000);
  expect(baseURL).toBe("http://127.0.0.1:3101");
  const db = new Client({ connectionString: process.env.TEST_DATABASE_URL });
  await db.connect();
  try {
    const id = Math.floor(Math.random() * 1e9);
    const send = async (n: number, data: object) => {
      const response = await request.post("/api/webhooks/telegram", {
        headers: { "x-telegram-bot-api-secret-token": "aashray-fixture" },
        data: {
          update_id: id + n,
          message: {
            message_id: id + n,
            chat: { type: "group", id: -77 },
            from: { id, is_bot: false },
            ...data,
          },
        },
      });
      expect(response.status()).toBe(200);
    };
    const report = {
      text: "/report@AashrayAIBot बाढ़ का पानी स्कूल के पास बढ़ रहा है। Children are trapped near the crossing.",
    };
    await send(0, report);
    await send(0, report);
    await send(1, { text: "/location@AashrayAIBot Example crossing" });
    const location = await db.query(
      "select location from reports where chat='-77' and message=$1",
      [String(id)],
    );
    expect(location.rows[0].location.address).toBe("Example crossing");
    await send(2, { location: { longitude: 77.22, latitude: 28.62 } });
    const { rows } = await db.query(
      "select id,location from reports where chat='-77' and message=$1 and source='telegram'",
      [String(id)],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].location.point).toEqual([77.22, 28.62]);
    const params = [rows[0].id];
    await expect
      .poll(
        async () =>
          (
            await db.query(
              "select stage,error from workflow_runs where report_id=$1",
              params,
            )
          ).rows[0],
        { timeout: 135000, intervals: [1000, 2000] },
      )
      .toMatchObject({ stage: "Complete" });
    const stages = await db.query(
      "select distinct stage from report_analyses where report_id=$1 order by stage",
      params,
    );
    expect(stages.rows.map((r) => r.stage)).toEqual([
      "correlation",
      "intake",
      "response",
      "triage",
    ]);
    const incident = await db.query(
      "select category,point is not null as located from incidents join incident_reports on id=incident_id where report_id=$1",
      params,
    );
    expect(incident.rows).toEqual([{ category: "Flood", located: true }]);
    await send(3, { text: "/status@AashrayAIBot" });
    await expect
      .poll(async () =>
        (
          await db.query(
            "select key from outbox_events where done and topic='telegram' and (report_id=$1 or key=$2)",
            [...params, "reply:" + (id + 3)],
          )
        ).rows.map((r) => r.key),
      )
      .toEqual(
        expect.arrayContaining([
          "ack:" + params[0],
          "urgent:" + params[0] + ":admin",
          "reply:" + (id + 3),
        ]),
      );
  } finally {
    await db.end();
  }
});
