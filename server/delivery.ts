import { sql } from "drizzle-orm";
import { rows, transaction, notify } from "./store";
import { send } from "./telegram";
export async function deliver(id: string) {
  const [job] = await rows<{
    payload: Parameters<typeof send>[0];
    attempts: number;
  }>(
    sql`update outbox_events set due=now()+interval '90 seconds',attempts=attempts+1 where topic='telegram' and id=${id} and not done and due<=now() and attempts<5 returning payload,attempts`,
  );
  if (!job) return 0;
  let ok = true;
  try {
    await send(job.payload);
  } catch {
    ok = false;
  }
  const delay = ok || job.attempts >= 5 ? 0 : 2 ** job.attempts;
  await transaction(async (t) => {
    await rows(
      sql`insert into notification_deliveries(job,ok) values(${id},${ok})`,
      t,
    );
    await rows(
      sql`update outbox_events set done=${ok},due=now()+${delay}*interval '1 second' where id=${id}`,
      t,
    );
    if (!ok && !delay)
      await rows(
        sql`insert into notifications(key,kind) values(${"failed:" + id},'Notification delivery failed') on conflict do nothing`,
        t,
      );
  });
  return delay;
}
export async function reminders() {
  const pending = await rows<{
    id: string;
    incident_id: string | null;
    report_id: string;
  }>(
    sql`select id,incident_id,report_id from notifications n where kind='Critical preliminary report' and created_at<now()-interval '5 minutes' and not exists(select 1 from notification_receipts r where r.notification=n.id and acknowledged) and not exists(select 1 from notifications where key='reminder:'||n.id) limit 50`,
  );
  for (const n of pending)
    await transaction((t) =>
      notify(
        t,
        "reminder:" + n.id,
        "Critical alert not acknowledged",
        n.incident_id,
        n.report_id,
      ),
    );
}
