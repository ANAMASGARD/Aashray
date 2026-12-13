import { sleep } from "workflow";
import { stage } from "@/server/pipeline";
import { deliver, reminders } from "@/server/delivery";
import { rows } from "@/server/store";
import { sql } from "drizzle-orm";
async function processStep(id: string, step: Parameters<typeof stage>[1]) {
  "use step";
  await stage(id, step);
}
async function pending() {
  "use step";
  const jobs = await rows<{ id: string }>(
    sql`select id from outbox_events where topic='telegram' and not done and attempts<5 and due<=now() order by due limit 25`,
  );
  return jobs.map((j) => j.id);
}
async function attempt(id: string) {
  "use step";
  return deliver(id);
}
async function deliverOne(id: string) {
  for (let i = 0; i < 5; i++) {
    const wait = await attempt(id);
    if (!wait) return;
    await sleep(new Date(Date.now() + wait * 1000 + 300));
  }
}
export async function notifications() {
  "use workflow";
  await Promise.all((await pending()).map((id) => deliverOne(id)));
}
export async function response(id: string) {
  "use workflow";
  await processStep(id, "intake");
  await processStep(id, "triage");
  await Promise.all([notifications(), analyze(id)]);
  await notifications();
  if (await needsReview(id)) {
    await sleep("5m");
    await checkReminder();
    await notifications();
  }
}
async function needsReview(id: string) {
  "use step";
  return (
    (
      await rows(
        sql`select id from notifications where report_id=${id} and kind='Critical preliminary report'`,
      )
    ).length > 0
  );
}
async function checkReminder() {
  "use step";
  await reminders();
}
async function analyze(id: string) {
  await processStep(id, "correlation");
  await processStep(id, "response");
}
