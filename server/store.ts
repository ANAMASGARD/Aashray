import { Pool } from "pg";
import { attachDatabasePool } from "@vercel/functions";
import { drizzle } from "drizzle-orm/node-postgres";
import { sql, type SQL } from "drizzle-orm";
import { Fault, need } from "./config";
import { databaseUrl } from "@/db/connection";
import type { Point } from "@/lib/domain";

function connect() {
  const pool = new Pool({
    connectionString: databaseUrl(need("DATABASE_URL")),
    max: 5,
    connectionTimeoutMillis: 8000,
    idleTimeoutMillis: 10000,
  });
  if (process.env.VERCEL) attachDatabasePool(pool);
  return drizzle(pool);
}
let db: ReturnType<typeof connect> | undefined;
function client() {
  return (db ??= connect());
}
export type Tx = Pick<ReturnType<typeof client>, "execute">;
export function transaction<T>(f: (tx: Tx) => Promise<T>) {
  return client().transaction(f);
}
export async function rows<
  T extends Record<string, unknown> = Record<string, unknown>,
>(statement: SQL, tx: Tx = client()) {
  return (await tx.execute<T>(statement)).rows;
}
export async function one<
  T extends Record<string, unknown> = Record<string, unknown>,
>(statement: SQL, tx?: Tx) {
  const [r] = await rows<T>(statement, tx);
  if (!r) throw new Fault(404, "Record unavailable");
  return r;
}
export const geo = (p?: Point | null) =>
  p
    ? sql`ST_SetSRID(ST_MakePoint(${p[0]},${p[1]}),4326)::geography`
    : sql`null::geography`;
export const coords = (p: SQL) => sql`ST_AsGeoJSON(${p})::json->'coordinates'`;
export const json = (v: unknown) => sql`${JSON.stringify(v)}::jsonb`;
export const lock = async (t: Tx, k: string) =>
  rows(sql`select pg_advisory_xact_lock(hashtextextended(${k},0))`, t);
export async function limit(k: string, n = 25) {
  const key = k + ":" + Math.floor(Date.now() / 60000);
  const { count } = await one<{ count: number }>(
    sql`insert into rate_limits(key,count) values (${key},1) on conflict(key) do update set count=rate_limits.count+1 returning count`,
  );
  if (count > n) throw new Fault(429, "Too many requests. Retry in a minute.");
}
export type Actor = { id: string; admin: boolean };
export async function enqueue(
  t: Tx,
  key: string,
  topic: string,
  report: string | null,
  payload: unknown = {},
) {
  await rows(
    sql`insert into outbox_events(key,topic,report_id,payload) values (${key},${topic},${report},${json(payload)}) on conflict do nothing`,
    t,
  );
}
export async function notify(
  t: Tx,
  key: string,
  kind: string,
  incident: string | null,
  report: string | null = null,
  recipient: string | null = null,
) {
  const saved = await rows(
    sql`insert into notifications(key,kind,incident_id,report_id,recipient) values (${key},${kind},${incident},${report},${recipient}) on conflict do nothing returning id`,
    t,
  );
  if (
    saved.length &&
    !recipient &&
    process.env.TELEGRAM_ADMIN_CHAT_ID &&
    process.env.TELEGRAM_BOT_TOKEN
  )
    await enqueue(t, key + ":admin", "telegram", report, {
      admin: true,
      text: "Aashray • " + kind + ". Review the secure dashboard.",
    });
}
export async function record(t: Tx, id: string, kind: string) {
  const event = await one<{ id: string }>(
    sql`insert into incident_events(incident_id,kind) values(${id},${kind}) returning id`,
    t,
  );
  await rows(sql`update incidents set updated_at=now() where id=${id}`, t);
  await notify(t, "event:" + event.id, kind, id);
  const audience = await rows<{ owner: string | null; chat: string | null }>(
    sql`select distinct owner,chat from reports join incident_reports on report_id=id where incident_id=${id}`,
    t,
  );
  for (const a of audience) {
    if (a.owner)
      await notify(t, event.id + ":" + a.owner, kind, id, null, a.owner);
    if (a.chat && process.env.TELEGRAM_BOT_TOKEN)
      await enqueue(t, event.id + ":" + a.chat, "telegram", null, {
        chat: a.chat,
        text: "Aashray update • " + kind + ". Use /status for details.",
      });
  }
}
