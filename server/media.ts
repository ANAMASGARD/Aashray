import { get, put, del } from "@vercel/blob";
import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import { Fault, need } from "./config";
import { rows, one, type Actor } from "./store";
export const hash = (v: string | Buffer) =>
  createHash("sha256").update(v).digest("hex");
export const maxSize = 4_000_000;
export function mimeOf(b: Buffer) {
  const h = b.subarray(0, 16).toString("hex");
  if (h.startsWith("ffd8ff")) return "image/jpeg";
  if (h.startsWith("89504e470d0a1a0a")) return "image/png";
  if (h.startsWith("52494646") && b.toString("ascii", 8, 12) === "WEBP")
    return "image/webp";
  if (h.startsWith("52494646") && b.toString("ascii", 8, 12) === "WAVE")
    return "audio/wav";
  if (h.startsWith("4f676753")) return "audio/ogg";
  if (h.startsWith("494433") || /^ff(fb|f3|f2)/.test(h)) return "audio/mpeg";
  if (h.startsWith("664c6143")) return "audio/flac";
  if (h.startsWith("255044462d")) return "application/pdf";
  throw new Fault(415, "Use JPEG, PNG, WebP, PDF, WAV, MP3, FLAC or Ogg.");
}
export async function bounded(
  stream: ReadableStream<Uint8Array> | null,
  max = maxSize,
) {
  if (!stream) throw new Fault(400, "Empty file.");
  const reader = stream.getReader(),
    chunks: Buffer[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) {
      await reader.cancel();
      throw new Fault(413, "Upload exceeds size limit.");
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks);
}
export async function save(
  b: Buffer,
  owner: string | null,
  mime?: string,
  report: string | null = null,
) {
  if (b.length > maxSize) throw new Fault(413, "Maximum file size is 4 MB.");
  const type = mimeOf(b);
  if (
    mime &&
    mime !== type &&
    !["application/octet-stream", "audio/x-wav", "audio/opus"].includes(mime)
  )
    throw new Fault(415, "File type mismatch.");
  need("BLOB_READ_WRITE_TOKEN");
  const id = crypto.randomUUID(),
    path = "evidence/" + id;
  await put(path, b, {
    access: "private",
    contentType: type,
    addRandomSuffix: false,
  });
  try {
    await rows(
      sql`insert into report_evidence(id,owner,report_id,path,mime,hash,bytes) values(${id},${owner},${report},${path},${type},${hash(b)},${b.length})`,
    );
  } catch (e) {
    await del(path);
    throw e;
  }
  return { id, mime: type };
}
export async function readBlob(path: string) {
  need("BLOB_READ_WRITE_TOKEN");
  const result = await get(path, { access: "private" });
  if (!result?.stream) throw new Fault(404, "Evidence unavailable.");
  return result.stream;
}
export async function download(a: Actor, id: string) {
  const file = await one<{ path: string; mime: string }>(
    sql`select path,mime from report_evidence where id=${id} and (owner=${a.id} or (${a.admin} and report_id is not null))`,
  );
  return new Response(await readBlob(file.path), {
    headers: {
      "Content-Type": file.mime,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
      "Content-Disposition": "attachment",
      "Content-Security-Policy": "sandbox",
    },
  });
}
export async function cleanup() {
  const expired = await rows<{ id: string; path: string }>(
    sql`select id,path from report_evidence where created_at<now()-interval '30 days' or (report_id is null and created_at<now()-interval '1 day') limit 50`,
  );
  for (const f of expired) {
    await del(f.path);
    await rows(sql`delete from report_evidence where id=${f.id}`);
  }
  await rows(
    sql`delete from rate_limits where created_at<now()-interval '1 hour'`,
  );
  await rows(
    sql`delete from telegram_updates where created_at<now()-interval '30 days'`,
  );
  await rows(
    sql`delete from agent_sessions where updated_at<now()-interval '30 days'`,
  );
}
