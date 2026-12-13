"use client";
import { useRef, useState, useEffect } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { type Detail, type Point } from "@/lib/domain";
import {
  type Dossier,
  type Fact,
  claimReview,
  questionOptions,
} from "@/lib/trust";
import { PacketPanel } from "./packet";
import { Pin } from "./report";
import { api, useData } from "./client";
import { Button } from "./ui/button";
type Send = (action: string, data: unknown) => Promise<boolean>;
function ResponseForm({
  parent,
  request,
  send,
}: {
  parent: string;
  request?: string;
  send: Send;
}) {
  const [pin, select] = useState<Point>();
  const [audio, save] = useState<Blob>();
  const mic = useRef<MediaRecorder | null>(null);
  const [recording, set] = useState(false);
  const [key, rotate] = useState(() => crypto.randomUUID());
  useEffect(
    () => () => {
      if (mic.current) {
        mic.current.onstop = null;
        mic.current.stream.getTracks().forEach((t) => t.stop());
      }
    },
    [],
  );
  async function speak() {
    if (mic.current?.state === "recording") {
      mic.current.stop();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      mic.current = recorder;
      const parts: Blob[] = [];
      recorder.ondataavailable = (e) => parts.push(e.data);
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        try {
          save(
            await (
              await import("./voice")
            ).wav(new Blob(parts, { type: recorder.mimeType })),
          );
        } catch {
          toast.error("Could not process recording.");
        } finally {
          set(false);
        }
      };
      recorder.start();
      set(true);
      setTimeout(() => {
        if (recorder.state === "recording") recorder.stop();
      }, 28000);
    } catch {
      toast.error("Microphone unavailable. Attach a file or type a reply.");
    }
  }
  const [busy, wait] = useState(false);
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget,
          d = new FormData(form);
        wait(true);
        try {
          const files = d
            .getAll("media")
            .filter((v): v is File => v instanceof File && v.size > 0);
          const uploads: Blob[] = audio ? [...files, audio] : files;
          if (uploads.length > 5 || uploads.some((f) => f.size > 4000000))
            throw Error("Up to 5 files, 4 MB each.");
          const evidence = await Promise.all(
            uploads.map(
              async (f) => (await api<{ id: string }>("uploads", f)).id,
            ),
          );
          if (
            await send("reply", {
              parent,
              request,
              text: d.get("message"),
              location: pin
                ? { point: pin, source: "manual" }
                : { source: "unknown" },
              key,
              evidence,
            })
          ) {
            form.reset();
            select(undefined);
            save(undefined);
            rotate(crypto.randomUUID());
          }
        } catch (err) {
          toast.error(String(err));
        } finally {
          wait(false);
        }
      }}
    >
      <textarea
        className="case-input"
        name="message"
        aria-label="Your update"
        placeholder="Add new information…"
        maxLength={5000}
      />
      <input
        name="media"
        type="file"
        multiple
        aria-label="Additional evidence"
        accept="image/jpeg,image/webp,image/png,application/pdf,audio/wav,audio/ogg,audio/mpeg,audio/flac"
      />
      <div className="actions">
        <Button type="button" variant="outline" onClick={speak}>
          {recording ? "Stop recording" : "Record voice reply"}
        </Button>
        {audio && (
          <button type="button" onClick={() => save(undefined)}>
            Remove recording
          </button>
        )}
      </div>
      <details>
        <summary>Include a location {pin?.join(", ")}</summary>
        <Pin key={key} point={pin} pick={select} />
      </details>
      <Button disabled={recording || busy}>
        {busy ? "Uploading…" : "Submit update"}
      </Button>
    </form>
  );
}

function Ledger({
  facts,
  ops,
  send,
}: {
  facts: Fact[];
  ops: boolean;
  send: Send;
}) {
  const [filter, search] = useState("");
  return (
    <div className="stack">
      <h3>{ops ? "Evidence and provenance" : "Reported versus confirmed"}</h3>
      <p>
        AI observations and reporter statements are unverified until reviewed.
        Attachments show what was submitted with a report.
      </p>
      <input
        className="case-input"
        placeholder="Filter by field, status or source"
        type="search"
        onChange={(e) => search(e.target.value.toLowerCase())}
      />
      {facts
        .filter((f) =>
          [f.field, f.classification, f.origin.channel, f.value, f.status]
            .join(" ")
            .toLowerCase()
            .includes(filter),
        )
        .map((f) => (
          <details key={f.id} className="record">
            <summary>
              <b>{f.field}</b> · {f.correction || f.value}
              <small>
                {f.classification} · {f.origin.channel} ·{" "}
                {new Date(f.origin.submitted).toLocaleString()} · {f.status}
              </small>
            </summary>
            <div className="stack">
              <p>Original · {f.value}</p>
              <small>
                Report {f.report_id} · Claim {f.id}
                <br />
                {f.origin.model &&
                  f.origin.model + " v" + f.origin.version}{" "}
                {f.origin.observed && "Observed " + f.origin.observed}{" "}
                {f.origin.location.accuracyMeters != null &&
                  " ±" + f.origin.location.accuracyMeters + " m"}
              </small>
              {f.evidence.map((e) => (
                <a key={e.id} href={"/api/evidence/" + e.id}>
                  Inspect {e.mime} · {e.sha256.slice(0, 16)}
                </a>
              ))}
              {f.reviewed_at && (
                <p>
                  {f.status} · {f.reviewer} ·{" "}
                  {new Date(f.reviewed_at).toLocaleString()} {f.reason}{" "}
                  {f.related}
                </p>
              )}
              {ops && (
                <form
                  className="stack"
                  action={async (d) => {
                    await send("review", {
                      claim: f.id,
                      status: d.get("status"),
                      reason: d.get("reason"),
                      correction: d.get("correction") || undefined,
                      related: d.get("related") || undefined,
                    });
                  }}
                >
                  <div className="actions">
                    <select name="status" aria-label="Claim status">
                      {claimReview.shape.status.options.map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                    <select
                      aria-label="Supporting or contradictory claim"
                      name="related"
                    >
                      <option value="">Related claim if applicable</option>
                      {facts
                        .filter((x) => x.id !== f.id)
                        .map((x) => (
                          <option value={x.id} key={x.id}>
                            {x.id.slice(0, 6)} · {x.field} ·{" "}
                            {x.value.slice(0, 50)}
                          </option>
                        ))}
                    </select>
                  </div>
                  <input
                    className="case-input"
                    name="correction"
                    placeholder="Corrected value, if applicable"
                  />
                  <input
                    required
                    minLength={2}
                    className="case-input"
                    name="reason"
                    placeholder="Reason and supporting evidence"
                  />
                  <Button>Save claim review</Button>
                </form>
              )}
            </div>
          </details>
        ))}
    </div>
  );
}

export function Casebook({ details, ops }: { details: Detail; ops: boolean }) {
  const { reports, incident } = details,
    base = "incidents/" + incident.id + "/";
  const { data, error } = useData<Dossier>(base + "dossier");
  const [tab, select] = useState(ops ? "Trust" : "Evidence");
  const client = useQueryClient();
  async function send(action: string, body: unknown) {
    try {
      await api(base + action, body);
      await client.invalidateQueries();
      toast.success(
        action === "reply"
          ? "Received by Aashray. Processing update."
          : "Recorded",
      );
      return true;
    } catch (e) {
      toast.error(String(e));
      return false;
    }
  }
  if (!data || !reports.length)
    return <p>{error?.message ?? "Loading case history…"}</p>;
  const t = data.trust,
    issues = data.facts.filter(
      (f) =>
        ["Unknown", "Contradiction"].includes(f.classification) ||
        f.status === "Contradicted",
    );
  const tabs = [
    ...(ops ? ["Trust", "Fusion"] : []),
    "Evidence",
    "Questions",
    "Share packet",
    "Handoff",
  ];
  return (
    <section className="panel stack casebook">
      <div className="actions" role="group" aria-label="Incident sections">
        {tabs.map((x) => (
          <Button
            key={x}
            size="sm"
            aria-pressed={x === tab}
            variant={x === tab ? "default" : "outline"}
            onClick={() => select(x)}
          >
            {x}
            {x === "Questions" && data.requests.some((q) => !q.responses.length)
              ? " •"
              : ""}
          </Button>
        ))}
      </div>
      {tab === "Trust" && t && (
        <>
          <h3>Incident trust and evidence</h3>
          <div className="trust-grid">
            {[
              [t.reports, "Original reports"],
              [t.submissions, "Submissions"],
              [t.identities, "Identities"],
              [t.unique, "Unique files"],
              [t.copies, "Repeated files"],
              [t.forwarded, "Forwards"],
              [t.repeats, "Possible repeats"],
              [t.potential, "Possible sources"],
            ].map(([n, label]) => (
              <div key={label}>
                <b>{n}</b>
                {label}
              </div>
            ))}
          </div>
          <p>
            {t.channels.join(" · ")} · Source independence unknown. Different
            accounts can repeat one account’s information.
          </p>
          <p>
            {t.located} located ·{" "}
            {t.meters === null
              ? "Distance unknown"
              : t.meters + " m maximum from case pin"}{" "}
            · {t.minutes} min span, including receipt times where observation
            times are missing.
          </p>
          <p>
            {incident.urgency} urgency · {incident.verification} · External
            response — {data.handoffs[0]?.state ?? "Unconfirmed"}
          </p>
          <h3>Contradictions and unresolved questions</h3>
          {issues.length ? (
            issues.map((f) => (
              <p key={f.id}>
                {f.value} · {f.origin.channel} · {f.status}
              </p>
            ))
          ) : (
            <small>None recorded. Missing evidence may still exist.</small>
          )}
        </>
      )}
      {tab === "Evidence" && (
        <Ledger facts={data.facts} ops={ops} send={send} />
      )}
      {tab === "Fusion" && (
        <>
          <h3>Why these reports were grouped or separated</h3>
          {data.checks.map((c) => (
            <article key={c.report_id} className="stack record">
              <b>
                {c.decision} · {c.report_id.slice(0, 8)}
              </b>
              <p>{c.reason}</p>
              <small>
                {c.inputs.model} · {c.inputs.location} ·{" "}
                {c.inputs.forwarded
                  ? "Forwarded"
                  : c.inputs.duplicate
                    ? "Possible duplicate"
                    : "Independence unknown"}
              </small>
              {c.inputs.proposal && (
                <p>
                  AI proposal · {c.inputs.proposal.decision} ·{" "}
                  {c.inputs.proposal.reason}{" "}
                  {c.inputs.proposal.contradictions.join(" · ")}
                </p>
              )}
              {c.inputs.candidates.map((m) => (
                <div key={m.id}>
                  <Link href={"/dashboard/admin/incidents/" + m.id}>
                    {m.category} · {m.id.slice(0, 8)}
                  </Link>{" "}
                  · {m.meters} m · {m.minutes} min · Semantic similarity{" "}
                  {m.similarity?.toFixed(2) ?? "unknown"} ·{" "}
                  {m.compatible ? "Compatible" : "Different category"} ·{" "}
                  {m.eligible ? "Eligible" : "Outside matching rules"}
                  <small>
                    {[
                      m.identity && "Repeated identity",
                      m.media && "Identical file",
                      m.text && "Repeated text",
                    ]
                      .filter(Boolean)
                      .join(" · ") || "No exact repeat detected"}
                  </small>
                </div>
              ))}
              <form
                className="actions"
                action={async (d) => {
                  await send("association", {
                    report: c.report_id,
                    decision: d.get("decision"),
                    reason: d.get("reason"),
                  });
                }}
              >
                <select name="decision" aria-label="Review association">
                  <option>Accept</option>
                  <option>Reject</option>
                </select>
                <input
                  className="case-input"
                  name="reason"
                  required
                  minLength={2}
                  placeholder="Reviewer rationale"
                />
                <Button variant="outline">Record decision</Button>
              </form>
              <small>
                Review records your decision. Use merge, separate or link below
                to change grouping.
              </small>
            </article>
          ))}
        </>
      )}
      {tab === "Questions" && (
        <>
          <h3>Reporter clarifications</h3>
          {ops && (
            <form
              className="stack"
              action={async (d) => {
                await send("questions", {
                  report: d.get("report"),
                  question: d.get("custom") || d.get("question"),
                });
              }}
            >
              <select aria-label="Original report" name="report">
                {reports.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.source} · {r.id.slice(0, 8)} · {r.text.slice(0, 45)}
                  </option>
                ))}
              </select>
              <select aria-label="Clarification question" name="question">
                {questionOptions.map((q) => (
                  <option key={q}>{q}</option>
                ))}
              </select>
              <input
                name="custom"
                className="case-input"
                maxLength={400}
                placeholder="Optional custom question for private conversations"
              />
              <Button>Ask reporter</Button>
            </form>
          )}
          {data.requests.map((q) => (
            <article key={q.id} className="record stack">
              <b>{q.question}</b>
              <small>
                {q.delivery} · {new Date(q.created_at).toLocaleString()} ·{" "}
                {q.responses.length ? "Answered" : "Awaiting reply"}
              </small>
              {q.responses.map((s) => (
                <p key={s.id}>
                  {new Date(s.created_at).toLocaleString()} ·{" "}
                  {s.text || "Media or pin received"}
                </p>
              ))}
              {!ops && (
                <ResponseForm send={send} parent={q.report_id} request={q.id} />
              )}
            </article>
          ))}
          {!ops && (
            <details>
              <summary>Submit additional evidence</summary>
              <ResponseForm send={send} parent={reports.at(-1)!.id} />
            </details>
          )}
        </>
      )}
      {(tab === "Share packet" || tab === "Handoff") && (
        <PacketPanel
          key={tab}
          authority={tab === "Handoff"}
          base={base}
          ops={ops}
          reports={reports}
          data={data}
        />
      )}
    </section>
  );
}
