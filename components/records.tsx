"use client";
import { useState } from "react";
import Atlas from "./atlas";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import Link from "next/link";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Badge } from "./ui/badge";
import { needFor, needs } from "@/lib/facilities";
import { Casebook } from "./casebook";
import { Pin } from "./report";
import { gps } from "./gps";
import { api, useData } from "./client";
import {
  category,
  urgency,
  transitions,
  resource,
  type Resource,
  type Incident,
  type Original,
  type Detail,
  type Point,
} from "@/lib/domain";
export function Reports({
  reports,
  split,
}: {
  reports: Original[];
  split?: (id: string) => void;
}) {
  if (!reports.length) return <small>No submissions to show.</small>;
  return reports.map((r) => (
    <details className="record" key={r.id}>
      <summary>
        {r.source} · {r.category} · {r.stage}{" "}
        {r.duplicate && "· possible repeat"}
        <small>{new Date(r.created_at).toLocaleString()}</small>
      </summary>
      <div className="stack">
        <p>{r.text}</p>
        {r.error && <small>{r.error}</small>}
        <small>
          Reported location • {r.location.address}{" "}
          {r.location.point?.join(", ") || "Location pending"}
        </small>
        {r.files.map((f) => (
          <a key={f.id} href={"/api/evidence/" + f.id}>
            Download {f.mime} ↗<small>SHA-256 · {f.hash}</small>
          </a>
        ))}
        {r.analyses.map((a) => (
          <details key={a.stage}>
            <summary>
              {a.stage} · AI output, unverified · {a.model}
            </summary>
            <dl>
              {Object.entries(a.output).map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>
                    {Array.isArray(v) ? v.join(" • ") : JSON.stringify(v)}
                  </dd>
                </div>
              ))}
            </dl>
          </details>
        ))}
        {split && (
          <Button variant="outline" onClick={() => split(r.id)}>
            Separate report
          </Button>
        )}
      </div>
    </details>
  ));
}
export function IncidentDetail({
  id,
  ops,
  user,
}: {
  id: string;
  ops: boolean;
  user: string;
}) {
  const client = useQueryClient(),
    router = useRouter(),
    [busy, set] = useState(false);
  const [showServices, showNearby] = useState(false);
  const [pin, move] = useState<Point>();
  const { data, error } = useData<Detail>("incidents/" + id);
  const staff = useData<{ id: string }[]>("admin/staff", ops),
    others = useData<Incident[]>("incidents", ops);
  if (!data) return <p>{error?.message ?? "Loading incident…"}</p>;
  const { incident: i, reports, timeline, notes, guidance } = data;
  const need = needFor(i.category);
  async function act(action: string, extra: Record<string, unknown> = {}) {
    if (
      ["merge", "split", "approve", "reject", "resolve"].includes(action) &&
      !window.confirm("Confirm " + action + "? This action will be recorded.")
    )
      return;
    set(true);
    try {
      const result = await api<{ id: string }>(
        "incidents/" + id,
        { action, ...extra },
        "PATCH",
      );
      await client.invalidateQueries();
      toast.success("Recorded");
      if (result.id !== id)
        router.push("/dashboard/admin/incidents/" + result.id);
    } catch (e) {
      toast.error(String(e));
    } finally {
      set(false);
    }
  }
  const summary = [
    i.title,
    i.status,
    i.verification,
    i.urgency,
    ...guidance.map((g) => g.body),
    "No dispatch implied.",
  ].join("\n");
  return (
    <>
      <section className="panel stack">
        <div className="between">
          <h3>{i.title}</h3>
          <Badge>
            {i.status} · {i.verification}
          </Badge>
        </div>
        <div>
          {i.category} · {i.urgency} urgency{" "}
          {i.assigned && " · Assigned to " + i.assigned}
        </div>
        {ops && <p>Working summary, subject to review • {i.summary}</p>}
        {guidance.map((t) => (
          <p key={t.url}>
            {t.body} <a href={t.url}>Official guidance ↗</a>
          </p>
        ))}
        <div className="actions">
          <Button
            variant="outline"
            onClick={() =>
              navigator.clipboard.writeText(summary).then(
                () => toast.success("Summary copied"),
                () => toast.error("Clipboard unavailable"),
              )
            }
          >
            Copy status summary
          </Button>
          <a
            download={"incident-" + id + ".json"}
            href={
              "data:application/json;charset=utf-8," +
              encodeURIComponent(JSON.stringify(data, null, 2))
            }
          >
            Export private JSON ↓
          </a>
        </div>
        {data.relations.map((x) => (
          <Link key={x.id + x.kind} href={"/dashboard/admin/incidents/" + x.id}>
            {x.kind} → {x.id}
          </Link>
        ))}
      </section>
      <Casebook key={id} details={data} ops={ops} />
      {i.point ? (
        <>
          {!ops && need && (
            <div className="panel between">
              <div>
                <h3>{needs[need].label}</h3>
                <small>
                  Search Mapbox near your report pin. Availability is
                  unconfirmed.
                </small>
              </div>
              <Button
                aria-expanded={showServices}
                onClick={() => showNearby(!showServices)}
              >
                {showServices ? "Hide nearby services" : "Find nearby services"}
              </Button>
            </div>
          )}
          <Atlas
            key={showServices ? "search" : "detail"}
            focus={i.point}
            user={user}
            incident={i}
            simulation={ops}
            command={!ops && need && showServices ? "reporter" : undefined}
          />
        </>
      ) : (
        <small>Location pending</small>
      )}
      {ops && (
        <fieldset disabled={busy} className="panel stack">
          <h3>Review & coordination</h3>
          <div className="actions">
            {[
              ...Object.keys(transitions[i.status]).filter(
                (x) => x !== "assign",
              ),
              "verify",
              "reject",
              "approve",
            ].map((x) => (
              <Button variant="outline" key={x} onClick={() => act(x)}>
                {x === "approve" ? "Approve internal escalation" : x}
              </Button>
            ))}
          </div>
          <small>
            Approvals are internal only. No responders are contacted.
          </small>
          <form
            className="actions"
            action={(d) => act("assign", { staff: d.get("staff") })}
          >
            <select name="staff" required aria-label="Authorized staff">
              <option value="">Choose staff</option>
              {staff.data?.map((u) => (
                <option key={u.id}>{u.id}</option>
              ))}
            </select>
            <Button>Assign</Button>
          </form>
          <form
            className="actions"
            action={(d) => act("note", { note: d.get("note") })}
          >
            <Input name="note" required placeholder="Internal note" />
            <Button>Add note</Button>
          </form>
          <details>
            <summary>Correct assessment or location</summary>
            <form
              className="stack"
              action={(d) =>
                act("correct", {
                  point: pin,
                  category: d.get("category"),
                  urgency: d.get("urgency"),
                })
              }
            >
              <select
                aria-label="Category"
                name="category"
                defaultValue={i.category}
              >
                {category.options.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              <select
                aria-label="Urgency"
                name="urgency"
                defaultValue={i.urgency}
              >
                {urgency.options.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              <Pin point={pin ?? i.point ?? undefined} pick={move} />
              <Button>Save correction</Button>
            </form>
          </details>
          <form
            className="actions"
            action={(d) => act("merge", { target: d.get("target") })}
          >
            <select name="target" required aria-label="Merge destination">
              <option value="">Choose destination</option>
              {others.data
                ?.filter((o) => o.id !== id)
                .map((o) => (
                  <option value={o.id} key={o.id}>
                    {o.title} · {o.id.slice(0, 7)}
                  </option>
                ))}
            </select>
            <Button variant="outline">Merge into incident</Button>
            <Button
              variant="outline"
              formAction={(d) => act("link", { target: d.get("target") })}
            >
              Link related
            </Button>
            <Button
              variant="outline"
              formAction={(d) => act("unlink", { target: d.get("target") })}
            >
              Remove link
            </Button>
          </form>
          <details>
            <summary>Audit log and internal notes</summary>
            {notes?.map((n, j) => (
              <div key={j}>
                {n.action} · {JSON.stringify(n.detail)}
              </div>
            ))}
          </details>
        </fieldset>
      )}
      <section className="panel stack">
        <h3>Evidence & analysis</h3>
        <Reports
          reports={reports}
          split={
            ops && reports.length > 1
              ? (r) => act("split", { report: r })
              : undefined
          }
        />
      </section>
      <section className="panel stack">
        <h3>Timeline</h3>
        {timeline.map((t, j) => (
          <div className="between" key={j}>
            {t.kind}
            <small>{new Date(t.created_at).toLocaleString()}</small>
          </div>
        ))}
      </section>
      <Resources
        ops={false}
        initial={i.point ?? undefined}
        filter={i.category}
      />
    </>
  );
}
export function Resources({
  ops,
  initial,
  filter = "Unknown",
}: {
  ops: boolean;
  initial?: Point;
  filter?: string;
}) {
  const [point, locate] = useState(initial),
    [cat, set] = useState(filter),
    [edit, choose] = useState<Resource | null>();
  const data = useData<Resource[]>(
    (ops ? "admin/" : "") +
      "resources?category=" +
      encodeURIComponent(cat) +
      (point ? "&point=" + point.join(",") : ""),
  );
  return (
    <section className="mapped-page directory">
      <div className="stack directory-column">
        <h2>Find services</h2>
        <div className="actions">
          <select
            aria-label="Filter resources"
            value={cat}
            onChange={(e) => set(e.target.value)}
          >
            {category.options.map((c) => (
              <option key={c} value={c}>
                {c === "Unknown" ? "All categories" : c}
              </option>
            ))}
          </select>
          {ops ? (
            <Button onClick={() => choose(null)}>New resource</Button>
          ) : (
            <Button onClick={() => gps((p) => locate(p))}>Find near me</Button>
          )}
        </div>
        {ops && edit !== undefined && (
          <ResourceEditor
            key={edit?.id ?? "new"}
            item={edit}
            close={() => {
              choose(undefined);
              void data.refetch();
            }}
          />
        )}
        <small>Check availability and route safety before travelling.</small>
        {data.error && <p role="alert">{data.error.message}</p>}
        {data.isPending && <p role="status">Finding resources…</p>}
        {data.data?.length === 0 && (
          <p role="status">
            No verified listings for this selection. Change the category or
            location.
          </p>
        )}
        {data.data?.map((x) => (
          <div key={x.id} className="panel between">
            <div>
              <b>{x.name}</b> {x.verified ? "" : "• Hidden"}
              <small>
                {x.kind}{" "}
                {x.distance != null && "· " + Math.round(x.distance) + " m"}
              </small>
              <small>
                {x.freshness} ·{" "}
                {x.verified_at
                  ? new Date(x.verified_at).toLocaleString()
                  : "No recent check"}{" "}
                {x.authority}{" "}
                {x.freshness === "Confirmed available" &&
                  x.capacity != null &&
                  " · Capacity " + x.capacity}{" "}
                {x.accessibility}
              </small>
              <a href={x.url}>Source ↗</a> · {x.contact}
            </div>
            {ops && <Button onClick={() => choose(x)}>Edit</Button>}
          </div>
        ))}
      </div>
      <Atlas focus={point} onPick={locate} resources={data.data ?? []} />
    </section>
  );
}
function ResourceEditor({
  item,
  close,
}: {
  item: Resource | null;
  close: () => void;
}) {
  const [point, pick] = useState(item?.point ?? undefined);
  return (
    <form
      className="panel stack"
      action={async (d) => {
        try {
          await api(
            "admin/resources" + (item ? "/" + item.id : ""),
            {
              ...Object.fromEntries(d),
              categories: d.getAll("categories"),
              point,
              verified: d.has("verified"),
              confirm_check: d.has("confirm_check"),
              capacity: d.get("capacity") || undefined,
            },
            item ? "PATCH" : "POST",
          );
          close();
        } catch (e) {
          toast.error(String(e));
        }
      }}
    >
      <Input
        name="name"
        placeholder="Facility name"
        required
        defaultValue={item?.name}
      />
      <Input
        name="url"
        type="url"
        placeholder="Official HTTPS source"
        required
        defaultValue={item?.url}
      />
      <Input
        name="contact"
        placeholder="Published contact"
        defaultValue={item?.contact}
      />
      <select
        name="availability"
        aria-label="Availability"
        defaultValue={item?.availability ?? "Unknown"}
      >
        {resource.shape.availability.unwrap().options.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
      <Input
        name="authority"
        placeholder="Who verified this?"
        defaultValue={item?.authority ?? ""}
      />
      <Input
        name="capacity"
        type="number"
        min={0}
        placeholder="Confirmed capacity, if known"
        defaultValue={item?.capacity ?? ""}
      />
      <Input
        name="accessibility"
        placeholder="Accessibility information"
        defaultValue={item?.accessibility ?? ""}
      />
      <label>
        Information expires after (hours)
        <Input
          name="fresh_hours"
          type="number"
          min={1}
          max={8760}
          defaultValue={item?.fresh_hours ?? 24}
        />
      </label>
      <label>
        <input name="confirm_check" type="checkbox" /> I checked the published
        source now. Without a fresh check, availability is unknown.
      </label>
      <select name="kind" aria-label="Resource type" defaultValue={item?.kind}>
        {resource.shape.kind.options.map((c) => (
          <option key={c}>{c}</option>
        ))}
      </select>
      <div className="actions">
        {category.options.map((c) => (
          <label key={c}>
            <input
              type="checkbox"
              name="categories"
              value={c}
              defaultChecked={item?.categories.includes(c)}
            />{" "}
            {c}
          </label>
        ))}
      </div>
      <Pin point={point} pick={pick} />
      <label>
        <input
          type="checkbox"
          name="verified"
          defaultChecked={item?.verified}
        />{" "}
        I verified this listing against the official source. Publish to
        reporters.
      </label>
      <div className="actions">
        <Button>Save resource</Button>
        <Button type="button" variant="outline" onClick={close}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
