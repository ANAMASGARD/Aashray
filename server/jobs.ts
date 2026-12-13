import { start } from "workflow/api";
import { notifications, response } from "@/workflows/response";
import { rows } from "./store";
import { sql } from "drizzle-orm";
import { reminders } from "./delivery";
import { cleanup } from "./media";
import { embed } from "./agents";
import { vector } from "./search";
export async function pump() {
  const jobs = await rows<{ id: string; report_id: string }>(
    sql`update outbox_events set due=now()+interval '2 minutes',attempts=attempts+1 where id in (select id from outbox_events where topic='process' and not done and due<=now() order by due limit 10 for update skip locked) returning id,report_id`,
  );
  await Promise.all(
    jobs.map(async (job) => {
      try {
        const run = await start(response, [job.report_id]);
        await rows(
          sql`update workflow_runs set run=${run.runId} where report_id=${job.report_id}`,
        );
        await rows(sql`update outbox_events set done=true where id=${job.id}`);
      } catch {
        await rows(
          sql`update workflow_runs set error='Scheduling failed. Recovery pending.' where report_id=${job.report_id}`,
        );
      }
    }),
  );
  if (
    (
      await rows(
        sql`select id from outbox_events where topic='telegram' and not done and due<=now() and attempts<5 limit 1`,
      )
    ).length
  ) {
    try {
      await start(notifications, []);
    } catch {
      /* persisted jobs are picked up by recovery */
    }
  }
}
export async function recover() {
  await reminders();
  await rows(
    sql`update outbox_events o set done=false,due=now() from workflow_runs r where o.report_id=r.report_id and o.topic='process' and o.done and r.stage not in ('Complete','Manual review') and r.updated_at<now()-interval '15 minutes' and attempts<5`,
  );
  await pump();
  await cleanup();
  if (process.env.GOOGLE_API_KEY) {
    const missing = await rows<{ id: string; body: string }>(
      sql`select id,body from knowledge_chunks where embedding is null limit 10`,
    );
    for (const c of missing)
      await rows(
        sql`update knowledge_chunks set embedding=${vector(await embed(c.body))} where id=${c.id}`,
      );
  }
}
