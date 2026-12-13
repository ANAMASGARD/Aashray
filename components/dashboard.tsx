"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { UserButton } from "@clerk/nextjs";
import {
  QueryClient,
  QueryClientProvider,
  useQueryClient,
} from "@tanstack/react-query";
import {
  LayoutDashboard,
  FileText,
  Map,
  RadioTower,
  Mic,
  Settings2,
  Activity,
  Bell,
  MapPin,
  Plug,
  Plus,
  ChevronRight,
  PhoneCall,
} from "lucide-react";
import { toast, Toaster } from "sonner";
import { Button } from "./ui/button";
import { Alert, AlertDescription } from "./ui/alert";
import { Badge } from "./ui/badge";
import { Brand } from "./brand";
import { api, useData } from "./client";
import {
  type Notice,
  type Incident,
  type Original,
  critical,
  emergency,
} from "@/lib/domain";
import { IncidentDetail, Reports, Resources } from "./records";
import { Report } from "./report";
const Voice = dynamic(() => import("./voice"), { ssr: false });
const Atlas = dynamic(() => import("./atlas"), { ssr: false });
const reporter = [
  ["", "Overview", LayoutDashboard],
  ["report", "New report", Plus],
  ["voice", "Voice assistant", Mic],
  ["incidents", "My incidents", FileText],
  ["resources", "Nearby help", MapPin],
  ["notifications", "Updates", Bell],
] as const;
const staff = [
  ["", "Command center", RadioTower],
  ["incidents", "Incidents", FileText],
  ["map", "Live map", Map],
  ["notifications", "Alerts", Bell],
  ["resources", "Resources", MapPin],
  ["agents", "AI workflows", Activity],
  ["integrations", "Integrations", Plug],
] as const;
type Props = {
  mode: string;
  page: string;
  admin: boolean;
  id?: string;
  user: string;
};
export function Dashboard(p: Props) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { retry: 1, staleTime: 3000 } },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      <Shell {...p} />
      <Toaster richColors />
    </QueryClientProvider>
  );
}
function Shell({ mode, page, admin, id, user }: Props) {
  const ops = mode === "admin",
    base = "/dashboard/" + mode,
    links = ops ? staff : reporter;
  const client = useQueryClient(),
    notices = useData<Notice[]>("notifications");
  const ready = notices.isSuccess,
    latest = notices.data?.[0]?.id ?? "0";
  useEffect(() => {
    if (!ready) return;
    const stream = new EventSource("/api/events?cursor=" + latest);
    stream.onmessage = (e) => {
      const n = JSON.parse(e.data);
      toast(n.kind);
      if (
        localStorage.getItem("aashray.alerts") === "on" &&
        "speechSynthesis" in window
      )
        window.speechSynthesis.speak(
          new SpeechSynthesisUtterance("New Aashray alert"),
        );
      void client.invalidateQueries();
    };
    return () => stream.close();
  }, [ready, latest, client]);
  const unread = notices.data?.[0]?.unread;
  const name =
    mode === "settings" ? "Preferences" : links.find(([p]) => p === page)?.[1];
  return (
    <div className="workspace">
      <aside>
        <Brand />
        <span className="kicker">{ops ? "Operations" : "Citizen portal"}</span>
        <nav>
          {links.map(([p, label, Icon]) => (
            <Link
              href={base + "/" + p}
              key={p}
              aria-current={
                p === page && mode !== "settings" ? "page" : undefined
              }
            >
              <Icon />
              {label}
              {p === "notifications" && !!unread && <Badge>{unread}</Badge>}
            </Link>
          ))}
          <Link href="/dashboard/settings">
            <Settings2 />
            Settings
          </Link>
        </nav>
        {admin && (
          <Link
            className="switch"
            href={ops ? "/dashboard/reporter" : "/dashboard/admin"}
          >
            Switch to {ops ? "reporter" : "admin"} ↗
          </Link>
        )}
      </aside>
      <main>
        <div className="bar">
          <div className="actions">
            <Link href="/dashboard">Dashboard</Link>
            <ChevronRight size={15} />
            {name}
          </div>
          <UserButton />
        </div>
        <div className="desk stack">
          <div className="between">
            <h2>{id ? "Incident details" : name}</h2>
            {mode === "reporter" && page !== "report" && (
              <Button asChild variant="destructive">
                <Link href={base + "/report"}>
                  <Plus />
                  Report emergency
                </Link>
              </Button>
            )}
          </div>
          {!ops && (
            <Alert>
              <PhoneCall />
              <AlertDescription>
                <a href="tel:112">
                  {emergency} भारत में आपातकाल के लिए 112 पर कॉल करें।
                </a>
              </AlertDescription>
            </Alert>
          )}
          {mode === "settings" ? (
            <Preferences admin={admin} user={user} />
          ) : id ? (
            <IncidentDetail id={id} ops={ops} />
          ) : page === "report" ? (
            <Report />
          ) : page === "voice" ? (
            <Voice user={user} />
          ) : page === "resources" ? (
            <Resources ops={ops} />
          ) : page === "notifications" ? (
            <Inbox notices={notices.data} base={base} />
          ) : page === "integrations" ? (
            <Services />
          ) : page === "agents" ? (
            <Runs />
          ) : page === "map" ? (
            <Atlas />
          ) : (
            <Overview
              ops={ops}
              full={page === "incidents"}
              notices={notices.data}
            />
          )}
        </div>
      </main>
    </div>
  );
}
function Preferences({ admin, user }: { admin: boolean; user: string }) {
  const [language, set] = useState("auto"),
    [sound, enable] = useState(false);
  useEffect(() => {
    queueMicrotask(() =>
      enable(localStorage.getItem("aashray.alerts") === "on"),
    );
    const value = localStorage.getItem("language");
    if (value) queueMicrotask(() => set(value));
  }, []);
  return (
    <section className="panel stack">
      <h3>Account</h3>
      <p>Role • {admin ? "Administrator" : "Reporter"}</p>
      <small>{user}</small>
      <UserButton />
      <label>
        <input
          type="checkbox"
          checked={sound}
          onChange={(e) => {
            enable(e.target.checked);
            localStorage.setItem(
              "aashray.alerts",
              e.target.checked ? "on" : "off",
            );
          }}
        />{" "}
        Announce new alerts in this browser
      </label>
      <label>
        Speech language
        <select
          value={language}
          onChange={(e) => {
            localStorage.setItem("language", e.target.value);
            set(e.target.value);
          }}
        >
          <option value="auto">Detect from conversation</option>
          <option value="en-IN">English</option>
          <option value="hi-IN">हिंदी</option>
        </select>
      </label>
      <Link href="/dashboard">Return to dashboard →</Link>
    </section>
  );
}
function Overview({
  ops,
  full,
  notices,
}: {
  ops: boolean;
  full: boolean;
  notices?: Notice[];
}) {
  const [offset, set] = useState(0);
  const stats = useData<{
    counts: Record<string, number>;
    sources: { source: string; total: number }[];
    stages: { stage: string; total: number }[];
  }>("admin/overview", ops && !full);
  const incidents = useData<Incident[]>("incidents?offset=" + offset);
  const reports = useData<Original[]>("reports?offset=" + offset);
  return (
    <>
      {!full &&
        (ops ? (
          <>
            <div className="metrics">
              {Object.entries(stats.data?.counts ?? {}).map(
                ([label, count]) => (
                  <article key={label} className="panel">
                    <small>{label}</small>
                    <strong>{count}</strong>
                  </article>
                ),
              )}
            </div>
            <div className="actions">
              {stats.data?.sources.map((x) => (
                <Badge variant="secondary" key={x.source}>
                  {x.source} · {x.total}
                </Badge>
              ))}
              {stats.data?.stages.map((x) => (
                <Badge variant="outline" key={x.stage}>
                  {x.stage} · {x.total}
                </Badge>
              ))}
            </div>
          </>
        ) : (
          <div className="panel between">
            <div>
              <h3>Talk to Aashray AI</h3>
              <small>
                Speak in Hindi or English. Confirm the draft before submitting.
              </small>
            </div>
            <Button asChild>
              <Link href="/dashboard/reporter/voice">
                <Mic />
                Start conversation
              </Link>
            </Button>
          </div>
        ))}
      <section className="panel stack">
        <h3>{full ? "Incident register" : "Recent incidents"}</h3>
        {incidents.error?.message ??
          (incidents.data?.length === 0
            ? "No incidents here yet."
            : !incidents.data
              ? "Loading…"
              : null)}
        {incidents.data?.map((i) => (
          <Link
            className="row"
            key={i.id}
            href={
              "/dashboard/" +
              (ops ? "admin" : "reporter") +
              "/incidents/" +
              i.id
            }
          >
            <div>
              <b>{i.title}</b>
              <small>
                {new Date(i.created_at).toLocaleString()} · {i.verification} ·{" "}
                {i.total} report(s)
              </small>
            </div>
            <span>{i.status}</span>
            <Badge variant={critical(i.urgency) ? "destructive" : "secondary"}>
              {i.urgency}
            </Badge>
            <ChevronRight size={17} />
          </Link>
        ))}
      </section>
      <section className="panel stack">
        <h3>Original reports</h3>
        {reports.error?.message ?? <Reports reports={reports.data ?? []} />}
      </section>
      {full && (
        <Pager
          offset={offset}
          set={set}
          more={incidents.data?.length === 50 || reports.data?.length === 50}
        />
      )}
      {!full && <Inbox notices={notices?.slice(0, 5)} />}
    </>
  );
}
function Pager({
  offset,
  set,
  more,
}: {
  offset: number;
  set: (n: number) => void;
  more: boolean;
}) {
  return (
    <div className="actions">
      <Button
        variant="outline"
        disabled={!offset}
        onClick={() => set(offset - 50)}
      >
        Previous
      </Button>
      Page {offset / 50 + 1}
      <Button disabled={!more} onClick={() => set(offset + 50)}>
        Next
      </Button>
    </div>
  );
}
function Inbox({
  notices: recent,
  base,
}: {
  notices?: Notice[];
  base?: string;
}) {
  const [offset, setOffset] = useState(0);
  const older = useData<Notice[]>(
    "notifications?offset=" + offset,
    !!base && offset > 0,
  );
  const notices = offset ? older.data : recent;
  const client = useQueryClient();
  const mark = async (id: string, action: string) => {
    try {
      await api("notifications/" + id + "/" + action, {});
      await client.invalidateQueries();
    } catch (e) {
      toast.error(String(e));
    }
  };
  return (
    <div className="panel stack">
      <h3>Notifications</h3>
      {!notices?.length && <small>No new alerts.</small>}
      {notices?.map((n) => (
        <div key={n.id} className="row">
          <div>
            {base && n.incident_id ? (
              <Link href={base + "/incidents/" + n.incident_id}>{n.kind}</Link>
            ) : (
              <b>{n.kind}</b>
            )}
            <small>{new Date(n.created_at).toLocaleString()}</small>
          </div>
          {!n.seen && (
            <Button variant="outline" onClick={() => mark(n.id, "read")}>
              Mark read
            </Button>
          )}
          {n.acknowledged ? (
            "Acknowledged"
          ) : (
            <Button onClick={() => mark(n.id, "acknowledge")}>
              Acknowledge
            </Button>
          )}
        </div>
      ))}
      {base && (offset > 0 || notices?.length === 50) && (
        <Pager offset={offset} set={setOffset} more={notices?.length === 50} />
      )}
    </div>
  );
}
function Services() {
  const data =
    useData<{ service: string; missing: string[] }[]>("admin/integrations");
  return (
    <div className="panel stack">
      <h3>Configuration</h3>
      <small>
        Checks environment variables only. Test each service separately.
      </small>
      {data.error?.message}
      {data.data?.map((s) => (
        <div key={s.service} className="row">
          <b>{s.service}</b>
          <small>{s.missing.join(", ") || "Configured"}</small>
        </div>
      ))}
    </div>
  );
}
function Runs() {
  const [offset, set] = useState(0);
  const runs = useData<
    {
      stage: string;
      report_id: string;
      run: string;
      error: string;
      source: string;
      updated_at: string;
    }[]
  >("admin/workflows?offset=" + offset);
  async function retry(path: string) {
    try {
      await api(path, {});
      toast.success("Recovery requested");
      await runs.refetch();
    } catch (e) {
      toast.error(String(e));
    }
  }
  return (
    <div className="panel stack">
      <div className="between">
        <h3>Intake → Triage → Correlation → Response</h3>
        <Button onClick={() => retry("admin/recover")}>
          Recover pending jobs
        </Button>
      </div>
      {runs.error?.message}
      {runs.data?.map((r) => (
        <div className="row" key={r.report_id}>
          <div>
            <b>
              {r.source} · {r.stage}
            </b>
            <small>
              {r.run || r.report_id} · {new Date(r.updated_at).toLocaleString()}
            </small>
            {r.error}
          </div>
          {["Failed", "Manual review", "Queued"].includes(r.stage) && (
            <Button onClick={() => retry("admin/workflows/" + r.report_id)}>
              Retry
            </Button>
          )}
        </div>
      ))}
      <Pager offset={offset} set={set} more={runs.data?.length === 50} />
    </div>
  );
}
