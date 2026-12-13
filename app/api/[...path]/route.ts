import { sql } from "drizzle-orm";
import { z } from "zod";
import { actor, requireAdmin } from "@/server/access";
import { csv, diagnostics, Fault, need } from "@/server/config";
import { submit } from "@/server/intake";
import { receive, secret } from "@/server/telegram";
import {
  list,
  detail,
  originals,
  stats,
  update,
  saveResource,
} from "@/server/incidents";
import { directory } from "@/server/search";
import { pump, recover } from "@/server/jobs";
import { limit, rows, one } from "@/server/store";
import {
  reportInput,
  category,
  coordinate,
  dialogue,
  safeAdvice,
  emergency,
} from "@/lib/domain";
import { bounded, download, save } from "@/server/media";
import { issueVoiceToken } from "@/server/live";
import { ask, history } from "@/server/agents";
import { streamingTranscript } from "@/server/stream";
import { speak, transcribe } from "@/server/speech";
import { mapRequest } from "@/server/maps";
import { dossier, coordinateCase } from "@/server/dossier";
import { prepare } from "@/server/packets";
import { followup } from "@/lib/trust";
import { events, inbox, receipt } from "@/server/events";

const uid = (id: string) => z.uuid().parse(id);
const number = z.coerce.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
async function body(req: Request) {
  try {
    return JSON.parse((await bounded(req.body, 30000)).toString()) as unknown;
  } catch {
    throw new Fault(400, "Expected a JSON request up to 30 KB.");
  }
}
async function serve(req: Request, path: string[]) {
  const url = new URL(req.url),
    q = url.searchParams,
    route = path.join("/"),
    [root, second, third] = path;
  const get = req.method === "GET",
    post = req.method === "POST",
    patch = req.method === "PATCH";
  if (get && route === "health") return { service: "Aashray", ok: true };
  if (post && route === "webhooks/telegram") {
    secret(
      req.headers.get("x-telegram-bot-api-secret-token"),
      need("TELEGRAM_WEBHOOK_SECRET"),
    );
    await receive(await body(req));
    await pump();
    return { ok: true };
  }
  if (get && route === "maintenance") {
    secret(req.headers.get("authorization"), "Bearer " + need("CRON_SECRET"));
    await recover();
    return { ok: true };
  }
  if (
    !get &&
    req.headers.has("origin") &&
    new URL(req.headers.get("origin")!).host !== req.headers.get("host")
  )
    throw new Fault(403, "Unexpected origin.");
  const a = await actor();
  if (root === "admin") requireAdmin(a);
  const offset = number.parse(q.get("offset") ?? 0);
  if (!get || route === "events")
    await limit(a.id + ":" + root, root === "uploads" ? 12 : 30);
  if (root === "incidents" && path.length === 3) {
    const id = uid(second);
    if (get && third === "dossier") return dossier(a, id);
    if (post && ["packet", "preview", "share", "revoke"].includes(third))
      return prepare(a, id, third, await body(req));
    if (
      post &&
      ["questions", "review", "association", "handoff"].includes(third)
    ) {
      const result = await coordinateCase(a, id, third, await body(req));
      await pump();
      return result;
    }
    if (post && third === "reply") {
      const data = followup.parse(await body(req));
      const result = await submit(
        { ...data, source: "web", category: "Unknown" },
        a.id,
        undefined,
        { ...data, incident: id },
      );
      await pump();
      return result;
    }
  }
  if (get) {
    if (root === "reports" && path.length <= 2)
      return originals(a, offset, undefined, second && uid(second));
    if (route === "incidents" || route === "maps/incidents") {
      const box = q.get("bounds")
        ? z
            .tuple([z.number(), z.number(), z.number(), z.number()])
            .parse(q.get("bounds")!.split(",").map(Number))
        : undefined;
      return list(a, offset, undefined, box);
    }
    if (root === "incidents" && path.length === 2)
      return detail(a, uid(second), offset);
    if (root === "evidence") return download(a, uid(second));
    if (["resources", "maps/resources", "admin/resources"].includes(route))
      return directory(
        q.get("category") ? category.parse(q.get("category")) : null,
        q.get("point")
          ? coordinate.parse(q.get("point")!.split(",").map(Number))
          : undefined,
        root === "admin",
        offset,
      );
    if (route === "admin/overview") return stats();
    if (route === "admin/integrations") return diagnostics();
    if (route === "admin/staff")
      return rows(
        sql`select u.id from users u left join user_roles r on r.user_id=u.id where r.role='admin' or u.id=any(string_to_array(${csv("ADMIN_CLERK_USER_IDS").join(",")},','))`,
      );
    if (route === "admin/workflows")
      return rows(
        sql`select w.*,r.source,r.category,l.incident_id from workflow_runs w join reports r on w.report_id=r.id left join incident_reports l on l.report_id=r.id order by updated_at desc limit 50 offset ${offset}`,
      );
    if (route === "notifications") return inbox(a, offset);
    if (route === "events")
      return events(
        a,
        number.parse(req.headers.get("last-event-id") ?? q.get("cursor") ?? 0),
        req.signal,
      );
    if (root === "voice" && second === "sessions")
      return history(a.id, uid(third));
  }
  if (post && route === "reports") {
    const data = reportInput.parse(await body(req));
    const result = await submit(data, a.id);
    await pump();
    return {
      ...result,
      advice: emergency,
      warning: !process.env.GOOGLE_API_KEY
        ? "AI unavailable. Configure GOOGLE_API_KEY. Report saved for review."
        : undefined,
    };
  }
  if (patch && root === "incidents" && path.length === 2) {
    requireAdmin(a);
    const result = await update(a, uid(second), await body(req));
    await pump();
    return result;
  }
  if (post && route === "uploads")
    return save(
      await bounded(req.body),
      a.id,
      req.headers.get("content-type")?.split(";")[0],
    );
  if (post && route === "voice/live") return issueVoiceToken(a.id);
  if (post && route === "voice/stream") return streamingTranscript(req);
  if (post && route === "voice/transcribe")
    return transcribe(await bounded(req.body), req.signal);
  if (post && route === "voice/respond") {
    const data = z
      .object({ session: z.uuid(), text: z.string().trim().min(1).max(2500) })
      .parse(await body(req));
    const result = await ask(
      "intake",
      dialogue,
      data.session,
      a.id,
      data.text,
      [],
      req.signal,
    );
    if (!safeAdvice(result.reply))
      throw new Fault(422, "Please continue with the written report.");
    return result;
  }
  if (post && route === "voice/synthesize") {
    const { text, language } = z
      .object({
        text: z.string().min(1).max(1500),
        language: z.enum(["hi-IN", "en-IN"]).optional(),
      })
      .parse(await body(req));
    return speak(text, language, req.signal);
  }
  if (post && ["maps/geocode", "maps/directions"].includes(route))
    return mapRequest(a, second, await body(req));
  if ((post || patch) && root === "admin" && second === "resources")
    return saveResource(a, await body(req), third && uid(third));
  if (post && root === "admin" && second === "workflows") {
    const id = uid(third);
    await one(
      sql`update outbox_events set done=false,due=now(),attempts=0 where topic='process' and report_id=${id} and exists(select 1 from workflow_runs where report_id=${id} and stage in ('Failed','Manual review','Queued')) returning id`,
    );
    await pump();
    return { ok: true };
  }
  if (post && route === "admin/recover") {
    await recover();
    return { ok: true };
  }
  if (
    post &&
    root === "notifications" &&
    ["read", "acknowledge"].includes(third)
  )
    return receipt(a, number.parse(second), third === "acknowledge");
  throw new Fault(404, "Unknown endpoint.");
}
async function handle(
  req: Request,
  ctx: { params: Promise<{ path: string[] }> },
) {
  try {
    const result = await serve(req, (await ctx.params).path);
    return result instanceof Response
      ? result
      : Response.json(result, {
          headers: { "Cache-Control": "private, no-store" },
        });
  } catch (e) {
    const error =
      e instanceof Fault
        ? e
        : e instanceof z.ZodError
          ? new Fault(
              400,
              "Invalid " +
                e.issues[0].path.join(".") +
                " • " +
                e.issues[0].message,
            )
          : new Fault(
              503,
              "Service unavailable. Check integrations and database migrations.",
            );
    return Response.json(
      { error: error.message },
      {
        status: error.status,
        headers: { "Cache-Control": "private, no-store" },
      },
    );
  }
}
export { handle as GET, handle as POST, handle as PATCH };
