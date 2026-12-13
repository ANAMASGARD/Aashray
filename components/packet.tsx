"use client";
import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "./ui/button";
import { api } from "./client";
import {
  packetText,
  recipients,
  type Packet,
  type Options,
} from "@/lib/packet";
import type { Original } from "@/lib/domain";
import { handoffStates, type Dossier } from "@/lib/trust";

type Preview = { packet: Packet; digest: string };
export function PacketPanel({
  base,
  ops,
  authority,
  reports,
  data,
}: {
  base: string;
  ops: boolean;
  authority: boolean;
  reports: Original[];
  data: Dossier;
}) {
  const client = useQueryClient();
  const [options, set] = useState<Options>({
    report: reports[0].id,
    recipient: recipients[authority ? 2 : 0],
    hours: 24,
    location: "hidden",
    details: false,
    manifest: false,
    contact: "",
    includeContact: false,
  });
  const [preview, show] = useState<Preview>(),
    [consent, allow] = useState(false),
    [prepared, save] = useState<Packet>(),
    [link, share] = useState(""),
    [busy, pending] = useState(false);
  function reset() {
    allow(false);
    show(undefined);
    save(undefined);
    share("");
  }
  function change(p: Partial<Options>) {
    reset();
    set({ ...options, ...p });
  }
  async function run(fn: () => Promise<void>) {
    pending(true);
    try {
      await fn();
      await client.invalidateQueries({ queryKey: [base + "dossier"] });
    } catch (e) {
      toast.error(String(e));
    } finally {
      pending(false);
    }
  }
  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success("Copied");
    } catch {
      toast.error("Select and copy the text manually.");
    }
  };
  const state = data.handoffs[0]?.state;
  const next = handoffStates[handoffStates.findIndex((s) => s === state) + 1];
  const approved = { options, consent, digest: preview?.digest };
  return (
    <div className="stack">
      <h3>
        {authority ? "Prepare Emergency Handoff" : "Share Incident Packet"}
      </h3>
      <p>
        Review every field. Anyone with the link can read this snapshot until it
        expires or you revoke it. Copies and downloads cannot be recalled.
      </p>
      {authority && (
        <div className="actions">
          <Button asChild variant="destructive">
            <a href="tel:112">Call 112 in India</a>
          </Button>
          <a
            href="https://www.mha.gov.in/index.php/nirbhayaerss-section"
            target="_blank"
            rel="noreferrer"
          >
            Official ERSS information ↗
          </a>
        </div>
      )}
      <fieldset disabled={busy} className="stack">
        <div className="actions">
          <label>
            Source report
            <select
              value={options.report}
              onChange={(e) => change({ report: e.target.value })}
            >
              {reports.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.source} · {r.id.slice(0, 8)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Recipient
            <select
              disabled={authority}
              value={options.recipient}
              onChange={(e) =>
                change({ recipient: e.target.value as Options["recipient"] })
              }
            >
              {recipients.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </label>
          <label>
            Location
            <select
              value={options.location}
              onChange={(e) =>
                change({ location: e.target.value as Options["location"] })
              }
            >
              <option value="hidden">Hidden</option>
              <option value="landmark">Reported address</option>
              <option value="exact">Address and exact pin</option>
            </select>
          </label>
          <label>
            Link expires in
            <select
              value={options.hours}
              onChange={(e) =>
                change({ hours: Number(e.target.value) as Options["hours"] })
              }
            >
              {[1, 6, 24].map((h) => (
                <option key={h} value={h}>
                  {h} h
                </option>
              ))}
            </select>
          </label>
        </div>
        <label>
          <input
            type="checkbox"
            checked={options.details}
            onChange={(e) => change({ details: e.target.checked })}
          />{" "}
          Include detailed claims and AI drafts. These may contain sensitive
          details.{" "}
          {ops && "The reviewer summary can include linked submissions."}
        </label>
        <label>
          <input
            type="checkbox"
            checked={options.manifest}
            onChange={(e) => change({ manifest: e.target.checked })}
          />{" "}
          Include attachment types only
        </label>
        <label>
          <input
            type="checkbox"
            checked={options.includeContact}
            onChange={(e) =>
              change({ includeContact: e.target.checked, contact: "" })
            }
          />{" "}
          Include a contact I have permission to disclose
        </label>
        {options.includeContact && (
          <input
            className="case-input"
            aria-label="Approved contact"
            maxLength={120}
            value={options.contact}
            onChange={(e) => change({ contact: e.target.value })}
          />
        )}
        <Button
          variant="outline"
          onClick={() =>
            run(async () => {
              reset();
              show(await api<Preview>(base + "preview", options));
            })
          }
        >
          Preview redactions
        </Button>
        {preview && (
          <>
            <pre className="packet-preview">
              {packetText(prepared ?? preview.packet)}
            </pre>
            <label>
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => {
                  allow(e.target.checked);
                  if (!e.target.checked) {
                    save(undefined);
                    share("");
                  }
                }}
              />{" "}
              I reviewed this preview and consent to disclosing these fields to
              the selected recipient.
            </label>
            <div className="actions">
              <Button
                disabled={!consent}
                onClick={() =>
                  run(async () =>
                    save(
                      (await api<{ packet: Packet }>(base + "packet", approved))
                        .packet,
                    ),
                  )
                }
              >
                Prepare packet
              </Button>
              <Button
                disabled={!consent}
                onClick={() =>
                  run(async () => {
                    const r = await api<{ token: string }>(
                      base + "share",
                      approved,
                    );
                    share(location.origin + "/packet#" + r.token);
                  })
                }
              >
                Create secure link
              </Button>
            </div>
          </>
        )}
        {prepared && (
          <div className="actions">
            <Button
              variant="outline"
              onClick={() => copy(packetText(prepared))}
            >
              Copy bilingual summary
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                run(async () => {
                  await (
                    await import("./pdf")
                  ).downloadPdf(packetText(prepared));
                })
              }
            >
              Download PDF
            </Button>
            <Button variant="outline" onClick={() => window.print()}>
              Print
            </Button>
            <a
              download="Aashray-packet-v1.json"
              href={
                "data:application/json;charset=utf-8," +
                encodeURIComponent(JSON.stringify(prepared, null, 2))
              }
            >
              Download JSON
            </a>
          </div>
        )}
        {link && (
          <div className="stack">
            <QRCodeSVG value={link} marginSize={4} size={190} />
            <input
              className="case-input"
              readOnly
              aria-label="Secure link"
              value={link}
            />
            <div className="actions">
              <Button onClick={() => copy(link)}>Copy link</Button>
              <Button
                variant="outline"
                onClick={() =>
                  navigator.share
                    ? navigator.share({ url: link }).catch(() => copy(link))
                    : copy(link)
                }
              >
                Share link
              </Button>
            </div>
          </div>
        )}
        {data.shares.map((s) => (
          <div className="between" key={s.id}>
            {s.recipient} ·{" "}
            {s.revoked_at
              ? "Revoked"
              : "Expires " + new Date(s.expires_at).toLocaleString()}
            {!s.revoked_at && (
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  run(async () => {
                    await api(base + "revoke", { share: s.id });
                    share("");
                  })
                }
              >
                Revoke
              </Button>
            )}
          </div>
        ))}
      </fieldset>
      {authority && (
        <>
          <h3>External response</h3>
          <p>
            Only record actions you can document. Preparing this packet sends
            nothing.
          </p>
          {data.handoffs.map((h) => (
            <p key={h.created_at}>
              {h.state} · {new Date(h.created_at).toLocaleString()}{" "}
              {h.reference}
            </p>
          ))}
          {state && next && (ops || next === "Handoff initiated") && (
            <form
              className="actions"
              action={(d) =>
                run(async () => {
                  await api(base + "handoff", {
                    state: next,
                    reference: d.get("reference"),
                  });
                })
              }
            >
              <input
                className="case-input"
                required
                minLength={4}
                name="reference"
                placeholder="Source, reference and time"
              />
              <Button disabled={busy}>Record {next}</Button>
            </form>
          )}
        </>
      )}
    </div>
  );
}
