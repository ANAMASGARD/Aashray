import { test, expect } from "@playwright/test";
import { Client } from "pg";
import AxeBuilder from "@axe-core/playwright";
test("public map, safety information and isolated rescue demo", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "How can we help?" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Medical help" }).click();
  await expect(page.getByText(/Tap the map/)).toBeVisible();
  await page.getByText("All services").click();
  await expect(
    page.getByRole("link", { name: /Emergency 112/ }),
  ).toHaveAttribute("href", "tel:112");
  await page.getByLabel("About Aashray").click();
  await expect(
    page.getByRole("heading", { name: /From fragmented reports/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /In immediate danger/ }),
  ).toBeVisible();
  await page.getByLabel("Next incident").click();
  await expect(
    page.getByText("Central junction", { exact: false }),
  ).toBeVisible();
  await page.getByRole("link", { name: /Explore demo/ }).click();
  await page.getByLabel("Include a forwarded copy of the photo").check();
  await expect(page.getByText("3 reports · 2 possible sources")).toBeVisible();
  await page.getByText("Clarification and next steps").click();
  await page.getByRole("button", { name: "Simulate reporter reply" }).click();
  await expect(page.getByText(/The east gate is blocked/)).toBeVisible();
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
  await expect(
    page.getByRole("heading", { name: "How can we help?" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Toggle Sidebar" }).click();
  await expect(
    page.getByRole("link", { name: "Voice assistant" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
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
  test.setTimeout(130000);
  const cookie = (value: string) => ({
    name: "fixture-user",
    value,
    url: baseURL!,
  });
  const user = "reporter-" + crypto.randomUUID();
  await context.addCookies([cookie(user)]);
  await page.goto("/dashboard");
  await expect(page.getByText("Start voice report")).toBeVisible();
  const reporterMap = page.url();
  await page.getByRole("button", { name: "Start voice report" }).click();
  await expect(page.getByText("Gemini Live", { exact: true })).toBeVisible();
  await expect(page).toHaveURL(reporterMap);
  await page.getByRole("button", { name: "Back to services" }).click();
  await page.getByLabel("Emergency report").fill("Test draft");
  await page.getByRole("button", { name: "Review" }).click();
  await expect(page.locator("#story")).toHaveValue("Test draft");
  await expect(page).toHaveURL(reporterMap);
  await context.setOffline(true);
  await page.getByRole("button", { name: "Save locally" }).click();
  await expect(
    page.getByText(/Waiting for connection · Not delivered/),
  ).toBeVisible();
  await context.setOffline(false);
  await page.getByText("Delete local copy").click();
  await expect(page.getByText("Restore draft")).toHaveCount(0);
  expect((await page.request.get("/api/admin/overview")).status()).toBe(403);
  const ops = await browser.newContext({ baseURL });
  await ops.addCookies([cookie("test-ops")]);
  const admin = await ops.newPage();
  await admin.goto("/dashboard/admin");
  await expect(
    admin.getByRole("button", { name: "Report heatmap on" }),
  ).toBeVisible();
  if (process.env.TEST_MAPBOX_TOKEN)
    await expect(admin.locator(".mapboxgl-canvas")).toBeVisible();
  else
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
      caption: "स्कूल के पास बाढ़ है, बच्चे फंसे हैं।",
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
  // Other tests can also have pending work. Match the precise submission
  // instead of assuming the latest workflow belongs to this reporter.
  const db = new Client({ connectionString: process.env.TEST_DATABASE_URL });
  await db.connect();
  const photoId = await db
    .query("select id from reports where chat='-77' and message=$1", [
      String(id),
    ])
    .finally(() => db.end());
  expect(photoId.rowCount).toBe(1);
  const complete = async (reportId: string) => {
    const find = async () =>
      (await runs()).find(
        (run: { report_id: string }) => run.report_id === reportId,
      );
    await expect
      .poll(async () => (await find())?.stage, { timeout: 45000 })
      .toBe("Complete");
    return (await find()).incident_id;
  };
  const latestOwn = async () =>
    (await (await page.request.get("/api/reports")).json())[0].id;
  const flood = await complete(photoId.rows[0].id);
  const photo = (
    await (await admin.request.get("/api/incidents/" + flood)).json()
  ).reports[0].files[0].id;
  expect((await page.request.get("/api/evidence/" + photo)).status()).toBe(404);
  expect((await admin.request.get("/api/evidence/" + photo)).status()).toBe(
    200,
  );
  await page.goto("/dashboard/reporter/voice");
  await page.getByText("Use turn-based voice").click();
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
  await expect(page.locator("textarea")).toHaveValue(
    "School ke paas बाढ़ है, children trapped",
  );
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText("Where is the flooding?")).toBeVisible();
  await page.reload();
  await page.getByText("Use turn-based voice").click();
  await expect(page.getByText("Where is the flooding?")).toBeVisible();
  await page.getByText("Review report draft").click();
  await page.getByPlaceholder("Longitude, latitude").fill(point.join(","));
  await page.getByText("Set pin").click();
  await page.getByText("Confirm and submit report").click();
  await expect(page).toHaveURL(/reporter\/incidents/);
  expect(await complete(await latestOwn())).toBe(flood);
  await expect
    .poll(
      async () =>
        (await (await admin.request.get("/api/incidents/" + flood)).json())
          .reports.length,
      { timeout: 35000 },
    )
    .toBe(2);
  const fwd = {
    ...telegram.message,
    from: { id: id + 5, is_bot: false },
    message_id: id + 2,
    forward_origin: { type: "user" },
  };
  await send({ update_id: id + 2, message: fwd });
  await send({
    update_id: id + 3,
    message: {
      ...fwd,
      message_id: id + 3,
      caption: undefined,
      photo: undefined,
      location: { longitude: point[0], latitude: point[1] },
    },
  });
  const base = "/api/incidents/" + flood + "/";
  const book = async () => (await admin.request.get(base + "dossier")).json();
  await expect
    .poll(async () => (await book()).trust?.reports, { timeout: 35000 })
    .toBe(3);
  const ledger = await book();
  expect(ledger.trust).toMatchObject({
    copies: 1,
    unique: 1,
    forwarded: 1,
    identities: 3,
    independence: "Unknown",
  });
  expect(ledger.checks).toHaveLength(3);
  expect(
    ledger.facts.find(
      (f: { field: string }) => f.field === "Original statement",
    ),
  ).toBeTruthy();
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
  expect(await complete(await latestOwn())).not.toBe(flood);
  await expect(
    admin.getByText(/Road accident near the crossing/).first(),
  ).toBeVisible({ timeout: 35000 });
  if (process.env.TEST_MAPBOX_TOKEN) {
    await admin.getByLabel("Category", { exact: true }).selectOption("Flood");
    await expect(admin.locator(".located").first()).toContainText(/Flood/);
    await admin
      .getByLabel("Category", { exact: true })
      .selectOption("Road accident");
    await expect(admin.locator(".located").first()).toContainText(
      /Road accident/,
    );
  }
  await admin.goto("/dashboard/admin/notifications");
  await expect(
    admin.getByText("Critical preliminary report", { exact: true }).first(),
  ).toBeVisible();
  await admin.goto("/dashboard/admin/incidents/" + flood);
  await admin.getByRole("button", { name: "verify", exact: true }).click();
  await expect(page.getByText(/Verified ·/).first()).toBeVisible({
    timeout: 35000,
  });
  await page.goto("/dashboard/reporter/incidents/" + flood);
  await page.getByRole("button", { name: "Find nearby services" }).click();
  await expect(
    page.getByRole("heading", { name: "Find shelter", level: 1 }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Hide nearby services" }).click();
  const own = await (await page.request.get("/api/incidents/" + flood)).json();
  const report = own.reports[0].id;
  const question = await admin.request.post(base + "questions", {
    data: { report, question: "Can you confirm the location?" },
  });
  expect(question.status()).toBe(200);
  await page.reload();
  await page.getByRole("button", { name: /^Questions/ }).click();
  await page.getByLabel("Your update").first().fill("Near the school entrance");
  await page.getByRole("button", { name: "Submit update" }).first().click();
  await expect
    .poll(async () => (await book()).requests[0].responses.length)
    .toBe(1);
  expect(await complete(await latestOwn())).toBe(flood);
  await page.getByRole("button", { name: "Share packet", exact: true }).click();
  await page.getByText("Preview redactions", { exact: true }).click();
  await expect(page.locator(".packet-preview")).toContainText("बाढ़");
  await expect(page.locator(".packet-preview")).not.toContainText(
    point[0].toString(),
  );
  await page.getByLabel(/I reviewed this preview/).check();
  await page.getByText("Prepare packet", { exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByText("Download PDF", { exact: true }).click();
  expect((await download).suggestedFilename()).toMatch(/pdf$/);
  await page.getByText("Create secure link", { exact: true }).click();
  const url = await page
    .getByLabel("Secure link", { exact: true })
    .inputValue();
  const reader = await browser.newPage();
  await reader.goto(url);
  await expect(reader.locator("main")).toContainText("Aashray organizes");
  await page
    .getByRole("button", { name: "Revoke", exact: true })
    .first()
    .click();
  await expect(
    page.getByText(/Revoked/, { exact: false }).first(),
  ).toBeVisible();
  await reader.goto(url);
  await expect(reader.locator("main")).toContainText("revoked");
  await reader.close();
  await page.getByRole("button", { name: "Handoff", exact: true }).click();
  await page.getByText("Preview redactions", { exact: true }).click();
  await page.getByLabel(/I reviewed this preview/).check();
  await page.getByText("Prepare packet", { exact: true }).click();
  await expect(page.getByText(/^Packet prepared ·/)).toBeVisible();
  await page
    .getByPlaceholder("Source, reference and time")
    .fill("Synthetic practice only");
  await page.getByText("Record Handoff initiated").click();
  await expect(page.getByText(/^Handoff initiated ·/)).toBeVisible();
  await ops.close();
});

test("keyboard access, navigation landmarks and automated WCAG checks", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const skip = page.getByRole("link", { name: "Skip to main content" });
  await page.keyboard.press("Tab");
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
  for (const path of ["/", "/demo", "/about"]) {
    if (path !== "/") await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    const scan = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(
      scan.violations.map(({ id, nodes }) => ({
        id,
        targets: nodes.map((n) => n.target),
      })),
      path,
    ).toEqual([]);
  }
});

test("keeps the share reader isolated and protects voice and admin data", async ({
  request,
}) => {
  const response = await request.get("/packet");
  expect(response.headers()["content-security-policy"]).toContain(
    "frame-ancestors 'none'",
  );
  expect(response.headers()["referrer-policy"]).toBe("no-referrer");
  expect(response.headers()["x-robots-tag"]).toContain("noindex");
  for (const token of ["invalid", "s".repeat(250)]) {
    const result = await request.post("/packet", { data: { token } });
    expect(result.status()).toBe(404);
    expect(result.headers()["cache-control"]).toContain("no-store");
  }
  const live = await request.post("/api/voice/live", { data: {} });
  expect(live.status()).toBe(401);
  expect(live.headers()["cache-control"]).toContain("no-store");
  expect((await request.get("/api/admin/integrations")).status()).toBe(401);
});
