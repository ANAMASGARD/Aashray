import { Api } from "grammy";
import { timingSafeEqual } from "node:crypto";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { emergency, location } from "@/lib/domain";
import { Fault, need, csv } from "./config";
import { bounded, hash, save, maxSize } from "./media";
import { acceptUpdate, submit } from "./intake";
import {
  lock,
  limit,
  rows,
  transaction,
  enqueue,
  record,
  json,
  geo,
} from "./store";
export function secret(actual: string | null, expected: string) {
  const a = Buffer.from(actual ?? ""),
    b = Buffer.from(expected);
  if (!expected || a.length !== b.length || !timingSafeEqual(a, b))
    throw new Fault(401, "Invalid secret.");
}
const file = z.object({
  file_unique_id: z.string().max(500).optional(),
  file_id: z.string().max(500),
  file_size: z.number().optional(),
});
const update = z.object({
  update_id: z.int(),
  message: z
    .object({
      message_id: z.int(),
      chat: z.object({ id: z.int(), type: z.string() }),
      from: z.object({ id: z.int(), is_bot: z.boolean() }).optional(),
      text: z.string().max(5000).optional(),
      caption: z.string().max(5000).optional(),
      photo: file.array().optional(),
      voice: file.optional(),
      audio: file.optional(),
      document: file.optional(),
      forward_origin: z.object({ type: z.string().max(40) }).optional(),
      reply_to_message: z.object({ message_id: z.int() }).optional(),
      location: z
        .object({
          longitude: z.number().min(-180).max(180),
          latitude: z.number().min(-90).max(90),
        })
        .optional(),
    })
    .optional(),
});
export function permitted(chat: string) {
  return (
    chat !== process.env.TELEGRAM_ADMIN_CHAT_ID &&
    csv("TELEGRAM_ALLOWED_CHAT_IDS").includes(chat)
  );
}
export async function receive(body: unknown) {
  const { update_id, message: m } = update.parse(body);
  if (!m || !m.from || m.from.is_bot) return;
  // Telegram service messages (e.g. group creation) are not reports.
  if (
    !m.text &&
    !m.photo?.length &&
    !m.document &&
    !m.audio &&
    !m.voice &&
    !m.location
  )
    return;
  const text = (m.text ?? m.caption ?? "").trim(),
    attachment = m.photo?.at(-1) ?? m.document ?? m.audio ?? m.voice;
  const [prefix] = text.split(/\s/);
  const [verb, target] = prefix.toLowerCase().split("@");
  const command = verb.startsWith("/") ? verb : "";
  const bot = process.env.TELEGRAM_BOT_USERNAME?.replace(
    /^@/,
    "",
  ).toLowerCase();
  if (
    command &&
    ((target && bot && target !== bot) ||
      !["/report", "/location", "/start", "/help", "/status"].includes(command))
  )
    return;
  const argument = text.slice(prefix.length).trim();
  const chat = String(m.chat.id),
    sender = hash("tg:" + m.from.id);
  // Acknowledge irrelevant updates so Telegram does not endlessly redeliver them.
  if (!permitted(chat)) return;
  const tg = {
    chat,
    sender,
    message: String(m.message_id),
    update: String(update_id),
    forwarded: !!m.forward_origin,
    forwardType: m.forward_origin?.type,
    chatType: m.chat.type,
    fileKey: attachment
      ? hash(attachment.file_unique_id ?? attachment.file_id)
      : undefined,
  };
  if (
    (await rows(sql`select id from telegram_updates where id=${tg.update}`))
      .length
  )
    return;
  await limit(sender);
  const loc = location.parse(
    m.location
      ? {
          point: [m.location.longitude, m.location.latitude],
          source: "telegram",
        }
      : command === "/location"
        ? { address: argument, source: "telegram" }
        : { source: "unknown" },
  );
  if (
    m.reply_to_message &&
    !command &&
    (attachment?.file_size ?? 0) <= maxSize
  ) {
    const [prompt] = await rows<{
      id: string;
      report_id: string;
      sender: string;
    }>(
      sql`select c.id,c.report_id,r.sender from clarifications c join reports r on r.id=c.report_id where r.chat=${chat} and c.reply_message=${String(m.reply_to_message.message_id)}`,
    );
    if (prompt) {
      if (prompt.sender !== sender) return;
      await submit(
        {
          source: "web",
          category: "Unknown",
          key: crypto.randomUUID(),
          text,
          evidence: [],
          location: loc,
        },
        null,
        { ...tg, file: attachment?.file_id },
        { parent: prompt.report_id, request: prompt.id },
      );
      return;
    }
  }
  if (
    command === "/location" ||
    m.location ||
    ["/status", "/start", "/help"].includes(command) ||
    (!attachment && (!text || (command === "/report" && !argument))) ||
    (attachment?.file_size ?? 0) > maxSize
  ) {
    await transaction(async (t) => {
      if (!(await acceptUpdate(t, tg))) return;
      let reply =
        emergency +
        " This chat processes reports with AI. Send /report with details, a photo, PDF or short audio. Then send a pin or /location landmark. Use /status.";
      if ((attachment?.file_size ?? 0) > maxSize)
        reply =
          "Attachment exceeds 4 MB. Please send a smaller file. " + emergency;
      else if (command === "/status") {
        const [r] = await rows(
          sql`select i.status,w.stage from reports r join workflow_runs w on r.id=w.report_id left join incident_reports l on l.report_id=r.id left join incidents i on i.id=l.incident_id where r.chat=${chat} and r.sender=${sender} order by r.created_at desc limit 1`,
          t,
        );
        reply = r
          ? "Latest report • " + (r.status ?? r.stage)
          : "No reports found.";
      } else if (loc.point || loc.address) {
        await lock(t, "incident-links");
        const [last] = await rows<{ id: string }>(
          sql`select id from reports where chat=${chat} and sender=${sender} and created_at>now()-interval '15 minutes' and location->'point' is null order by created_at desc limit 1 for update`,
          t,
        );
        if (last) {
          await rows(
            sql`update reports set location=${json(loc)} where id=${last.id}`,
            t,
          );
          const [i] = await rows<{ id: string }>(
            sql`update incidents set point=${geo(loc.point)} where point is null and id=(select incident_id from incident_reports where report_id=${last.id}) returning id`,
            t,
          );
          if (i) await record(t, i.id, "Incident location updated");
          reply = "Location added to your latest report.";
        } else
          reply =
            "Please send your report first, then share a pin within 15 minutes.";
      }
      await enqueue(t, "reply:" + update_id, "telegram", null, {
        chat,
        text: reply,
      });
    });
    return;
  }
  await submit(
    {
      text: command === "/report" ? argument : text,
      source: "web",
      key: crypto.randomUUID(),
      category: "Unknown",
      evidence: [],
      location: loc,
    },
    null,
    { ...tg, file: attachment?.file_id },
  );
}
export async function downloadTelegram(report: string, file: string) {
  const token = need("TELEGRAM_BOT_TOKEN");
  const f = await new Api(token).getFile(file);
  if (
    !f.file_path ||
    !/^[-a-zA-Z0-9_/]+\.[a-z0-9]+$/i.test(f.file_path) ||
    (f.file_size ?? 0) > maxSize
  )
    throw new Fault(415, "Unsupported Telegram file.");
  const response = await fetch(
    "https://api.telegram.org/file/bot" + token + "/" + f.file_path,
    {
      signal: AbortSignal.timeout(15000),
      redirect: "error",
      cache: "no-store",
    },
  );
  if (!response.ok) throw new Fault(502, "Telegram download failed.");
  await save(await bounded(response.body), null, undefined, report);
}
export async function send(p: {
  chat?: string;
  admin?: boolean;
  question?: string;
  replyTo?: string;
  text: string;
}) {
  const chat = p.admin ? need("TELEGRAM_ADMIN_CHAT_ID") : p.chat;
  if (
    !chat ||
    (!p.admin && !permitted(chat)) ||
    (p.admin && csv("TELEGRAM_ALLOWED_CHAT_IDS").includes(chat))
  )
    throw new Fault(403, "Check chat settings.");
  const message = await new Api(need("TELEGRAM_BOT_TOKEN")).sendMessage(
    chat,
    p.text,
    p.replyTo
      ? {
          reply_parameters: { message_id: Number(p.replyTo) },
          reply_markup: { force_reply: true, selective: true },
        }
      : undefined,
  );
  if (p.question)
    await rows(
      sql`update clarifications set reply_message=${String(message.message_id)} where id=${p.question}`,
    );
}
