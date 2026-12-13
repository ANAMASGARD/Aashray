import { sql } from "drizzle-orm";
import { rows, one, type Actor } from "./store";
export async function inbox(a: Actor, offset = 0, cursor?: number) {
  return rows<{
    id: string;
    kind: string;
    acknowledged: boolean;
  }>(sql`select n.id,kind,coalesce(n.incident_id,l.incident_id) incident_id,n.report_id,n.created_at, (count(*) filter(where r.owner is null) over())::int unread,r.owner is not null seen,r.acknowledged from notifications n left join notification_receipts r on r.notification=n.id and r.owner=${a.id} left join incident_reports l on l.report_id=n.report_id where ((n.recipient is null and ${a.admin}) or n.recipient=${a.id})
 ${cursor === undefined ? sql`order by n.id desc` : sql`and n.id>${cursor} order by n.id`} limit 50 offset ${offset}`);
}
export async function receipt(a: Actor, id: number, ack: boolean) {
  return one(
    sql`insert into notification_receipts(notification,owner,acknowledged) select id,${a.id},${ack} from notifications where id=${id} and ((recipient is null and ${a.admin}) or recipient=${a.id}) on conflict(notification,owner) do update set acknowledged=notification_receipts.acknowledged or excluded.acknowledged returning notification`,
  );
}
export function events(a: Actor, cursor: number, signal: AbortSignal) {
  const encoder = new TextEncoder();
  let cancelled = false;
  return new Response(
    new ReadableStream({
      cancel() {
        cancelled = true;
      },
      async start(c) {
        try {
          c.enqueue(encoder.encode("retry: 3000\n\n"));
          for (let i = 0; i < 6 && !signal.aborted && !cancelled; i++) {
            const batch = await inbox(a, 0, cursor);
            if (signal.aborted || cancelled) return;
            for (const e of batch) {
              cursor = Number(e.id);
              c.enqueue(
                encoder.encode(
                  "id: " +
                    cursor +
                    "\ndata: " +
                    JSON.stringify({ id: e.id, kind: e.kind }) +
                    "\n\n",
                ),
              );
            }
            c.enqueue(encoder.encode(": keepalive\n\n"));
            await new Promise((resolve) => setTimeout(resolve, 3500));
          }
        } finally {
          if (!cancelled) c.close();
        }
      },
    }),
    {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        "X-Accel-Buffering": "no",
      },
    },
  );
}
