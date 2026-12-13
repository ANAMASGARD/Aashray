import { test, expect } from "@playwright/test";
test("public map, safety information and isolated rescue demo", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: /Bridging crisis/ }),
  ).toBeVisible();
  await expect(page.locator('a[href="tel:112"]')).toBeVisible();
  await page.getByLabel("Next incident").click();
  await expect(
    page.getByText("Central junction", { exact: false }),
  ).toBeVisible();
  await page.getByText("Explore demo").click();
  await page.getByText("Verify flood report").click();
  await expect(page.getByText(/Verified by demo reviewer/)).toBeVisible();
  await page.getByText("Play simulation").click();
  await expect
    .poll(() => page.locator("progress").getAttribute("value"))
    .not.toBe("0");
  await page.getByText("Pause").click();
  await page.getByText("Reset").click();
  await expect(page.locator("progress")).toHaveAttribute("value", "0");
});
test("mobile layout and anonymous access", async ({ page, request }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
  expect((await request.get("/api/health")).ok()).toBe(true);
  expect((await request.get("/api/admin/overview")).status()).toBe(401);
  expect([401, 503]).toContain(
    (await request.post("/api/webhooks/telegram", { data: {} })).status(),
  );
});
test("isolated reporter, Telegram, voice, incident review and live updates", async ({
  page,
  context,
  baseURL,
  browser,
}) => {
  test.skip(
    !process.env.TEST_DATABASE_URL,
    "Requires disposable local PostgreSQL and test-only application copy.",
  );
  const cookie = (value: string) => ({
    name: "fixture-user",
    value,
    url: baseURL!,
  });
  const user = "reporter-" + crypto.randomUUID();
  await context.addCookies([cookie(user)]);
  await page.goto("/dashboard");
  await expect(page.getByText("Talk to Aashray AI")).toBeVisible();
  expect((await page.request.get("/api/admin/overview")).status()).toBe(403);
  const ops = await browser.newContext({ baseURL });
  await ops.addCookies([cookie("test-ops")]);
  const admin = await ops.newPage();
  await admin.goto("/dashboard/admin/map");
  await expect(
    admin.getByText(/NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN/),
  ).toBeVisible();
  const id = Math.floor(Math.random() * 1e9),
    point = [74 + Math.random() * 5, 15 + Math.random() * 10];
  const telegram = {
    update_id: id,
    message: {
      message_id: id,
      chat: { id: -77, type: "group" },
      from: { id, is_bot: false },
      caption: "Flood near the crossing",
      photo: [{ file_id: "mock" }],
    },
  };
  const send = (data: unknown) =>
    page.request.post("/api/webhooks/telegram", {
      data,
      headers: { "x-telegram-bot-api-secret-token": "aashray-fixture" },
    });
  const submitted = await send(telegram);
  expect(submitted.status(), await submitted.text()).toBe(200);
  await send(telegram);
  await send({
    update_id: id + 1,
    message: {
      ...telegram.message,
      message_id: id + 1,
      caption: undefined,
      photo: undefined,
      location: { longitude: point[0], latitude: point[1] },
    },
  });
  const runs = async () =>
    await (await admin.request.get("/api/admin/workflows")).json();
  await expect
    .poll(async () => (await runs())[0].stage, { timeout: 40000 })
    .toBe("Complete");
  const flood = (await runs())[0].incident_id;
  const photo = (
    await (await admin.request.get("/api/incidents/" + flood)).json()
  ).reports[0].files[0].id;
  expect((await page.request.get("/api/evidence/" + photo)).status()).toBe(404);
  expect((await admin.request.get("/api/evidence/" + photo)).status()).toBe(
    200,
  );
  await page.goto("/dashboard/reporter/voice");
  await page.getByText("Mute", { exact: true }).click();
  await context.grantPermissions(["microphone"]);
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const audio = new AudioContext();
      await audio.resume();
      const silent = audio.createBufferSource();
      silent.buffer = audio.createBuffer(
        1,
        audio.sampleRate * 3,
        audio.sampleRate,
      );
      const input = audio.createMediaStreamDestination();
      silent.connect(input);
      silent.start();
      return input.stream;
    };
  });
  await page.getByText("Tap to talk").click();
  await expect(page.getByText("Finish recording")).toBeVisible();
  await page.waitForTimeout(800);
  await page.getByText("Finish recording").click();
  await expect(page.locator("textarea")).toHaveValue("Flood at the crossing");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText("Where is the flooding?")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Where is the flooding?")).toBeVisible();
  await page.getByText("Review report draft").click();
  await page.getByPlaceholder("Longitude, latitude").fill(point.join(","));
  await page.getByText("Set pin").click();
  await page.getByText("Confirm and submit report").click();
  await expect(page).toHaveURL(/reporter\/incidents/);
  await expect.poll(async () => (await runs())[0].stage).toBe("Complete");
  await expect
    .poll(
      async () =>
        (await (await admin.request.get("/api/incidents/" + flood)).json())
          .reports.length,
      { timeout: 35000 },
    )
    .toBe(2);
  await page.goto("/dashboard/reporter/report");
  await page.locator("textarea").fill("Road accident near crossing");
  await page.locator("#category").selectOption("Road accident");
  await page.getByPlaceholder("Longitude, latitude").fill(point.join(","));
  await page.getByText("Set pin").click();
  await page.locator("#files").setInputFiles({
    name: "evidence.png",
    mimeType: "image/png",
    buffer: await page.screenshot(),
  });
  await page.getByText("Submit report").click();
  await expect(page).toHaveURL(/reporter\/incidents/);
  await expect
    .poll(async () => (await runs())[0].stage, { timeout: 30000 })
    .toBe("Complete");
  expect((await runs())[0].incident_id).not.toBe(flood);
  await expect(
    admin.getByText(/Road accident near the crossing/).first(),
  ).toBeVisible({ timeout: 35000 });
  await admin.goto("/dashboard/admin/notifications");
  await expect(
    admin.getByText("Critical preliminary report", { exact: true }).first(),
  ).toBeVisible();
  await admin.goto("/dashboard/admin/incidents/" + flood);
  await admin.getByRole("button", { name: "verify", exact: true }).click();
  await expect(page.getByText(/Verified ·/).first()).toBeVisible({
    timeout: 35000,
  });
  await ops.close();
});
