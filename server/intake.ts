import { sql } from "drizzle-orm";
import { type ReportForm, preliminary, emergency } from "@/lib/domain";
import {
  rows,
  one,
  transaction,
  enqueue,
  notify,
  json,
  lock,
  type Tx,
} from "./store";
import { Fault } from "./config";
import { hash } from "./media";
export type Telegram = {
  chat: string;
  message: string;
  sender: string;
  update: string;
  forwarded: boolean;
  file?: string;
};
export async function submit(
  data: ReportForm,
  user: string | null,
  tg?: Telegram,
) {
  return transaction(async (t) => {
    const key = tg
      ? "tg:" + tg.chat + ":" + tg.message
      : hash(user + ":" + data.key);
    await lock(t, key);
    if (data.occurred && Date.parse(data.occurred) > Date.now() + 60000)
      throw new Fault(400, "Time of incident cannot be in the future.");
    const [prior] = await rows<{ id: string }>(
      sql`select id from reports where source_key=${key}`,
      t,
    );
    if (prior) return { id: prior.id, duplicate: true };
    if (tg && !(await acceptUpdate(t, tg))) return { duplicate: true };
    const fingerprint = hash(
      data.text.toLowerCase().replace(/\s+/g, " ").trim() || key,
    );
    await lock(t, fingerprint);
    const report = await one<{ id: string }>(
      sql`insert into reports(owner,source,source_key,sender,chat,message,text,category,location,occurred,fingerprint,duplicate)
 values(${user},${tg ? "telegram" : data.source},${key},${tg?.sender ?? null},${tg?.chat ?? null},${tg?.message ?? null},${data.text},${data.category},${json(data.location)},${data.occurred ? new Date(data.occurred) : new Date()},${fingerprint},
 ${tg?.forwarded ?? false} or exists(select 1 from reports where fingerprint=${fingerprint} and created_at>now()-interval '24 hours')) returning id`,
      t,
    );
    const id = report.id;
    for (const f of data.evidence) {
      const result = await rows(
        sql`update report_evidence set report_id=${id} where id=${f} and owner=${user} and report_id is null returning id`,
        t,
      );
      if (!result.length)
        throw new Fault(400, "Evidence unavailable or already used.");
    }
    await rows(sql`insert into workflow_runs(report_id) values(${id})`, t);
    await enqueue(t, "process:" + id, "process", id, { file: tg?.file });
    if (preliminary(data.text))
      await notify(t, "urgent:" + id, "Critical preliminary report", null, id);
    if (tg)
      await enqueue(t, "ack:" + id, "telegram", id, {
        chat: tg.chat,
        text:
          emergency +
          " Report received for AI and human review." +
          (data.location.point || data.location.address
            ? ""
            : " Please send a location pin or reply with /location and a landmark."),
      });
    return { id, duplicate: false };
  });
}
export async function acceptUpdate(t: Tx, tg: Telegram) {
  return (
    (
      await rows(
        sql`insert into telegram_updates(id,chat,message) values(${tg.update},${tg.chat},${tg.message}) on conflict do nothing returning id`,
        t,
      )
    ).length > 0
  );
}
