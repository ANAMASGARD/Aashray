"use client";
import { useEffect, useState } from "react";
import { type ReportForm, reportInput } from "@/lib/domain";
import { Button } from "./ui/button";
import { api } from "./client";
import { toast } from "sonner";
type Saved = { data: ReportForm; queued: boolean };
async function storage(
  user: string,
  value?: Saved | null,
): Promise<Saved | undefined> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("aashray-reports", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("drafts");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  try {
    return await new Promise<Saved | undefined>((resolve, reject) => {
      const tx = db.transaction(
        "drafts",
        value === undefined ? "readonly" : "readwrite",
      );
      const store = tx.objectStore("drafts");
      const req =
        value === undefined
          ? store.get(user)
          : value === null
            ? store.delete(user)
            : store.put(value, user);
      tx.oncomplete = () =>
        resolve(value === undefined ? req.result : (value ?? undefined));
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
export async function forgetSaved(user: string, key: string) {
  if ((await storage(user))?.data.key === key) await storage(user, null);
}
export function Offline({
  user,
  current,
  restore,
  sent,
}: {
  user: string;
  current: () => ReportForm;
  restore: (r: ReportForm) => void;
  sent: () => void;
}) {
  const [saved, remember] = useState<Saved>(),
    [online, connect] = useState(true),
    [status, set] = useState(""),
    [busy, wait] = useState(false);
  useEffect(() => {
    let active = true;
    const change = () => connect(navigator.onLine);
    window.addEventListener("online", change);
    window.addEventListener("offline", change);
    storage(user)
      .then((d) => {
        if (active) {
          change();
          remember(d);
        }
      })
      .catch(() => set("Local storage unavailable."));
    return () => {
      active = false;
      window.removeEventListener("online", change);
      window.removeEventListener("offline", change);
    };
  }, [user]);
  async function save(queue: boolean) {
    const data = { ...current(), evidence: [] };
    if (!reportInput.safeParse(data).success)
      return toast.error("Enter a description before saving.");
    if (saved && !confirm("Replace the saved draft on this device?")) return;
    try {
      remember(await storage(user, { data, queued: queue }));
      set(queue ? "Waiting for connection" : "Saved locally");
    } catch {
      set("Failed to save on this device");
    }
  }
  async function deliver() {
    if (!saved) return;
    wait(true);
    set("Uploading text and location…");
    try {
      await api("reports", saved.data);
      set("Received by Aashray · Check processing in My incidents");
      remember(undefined);
      sent();
      await forgetSaved(user, saved.data.key).catch(() =>
        toast.warning("Received. Remove the local copy on this device."),
      );
    } catch {
      set("Failed to confirm receipt. Retry this saved report.");
    } finally {
      wait(false);
    }
  }
  return (
    <details open={!online || !!saved} className="record">
      <summary>Low bandwidth · {online ? "Online" : "Offline"}</summary>
      <div className="stack">
        <small>
          Keep one text and location draft on this device. Other people with
          browser access may see it. Attachments stay out of the queue. Add them
          under Questions once the case appears. Reopen this form to resume and
          confirm sending.
        </small>
        <div className="actions">
          <Button type="button" variant="outline" onClick={() => save(!online)}>
            Save locally
          </Button>
          {saved && (
            <>
              <Button
                type="button"
                disabled={busy}
                variant="outline"
                onClick={() => restore(saved.data)}
              >
                Restore draft
              </Button>
              <Button
                type="button"
                disabled={busy || !online}
                onClick={deliver}
              >
                Send saved text and location
              </Button>
              <Button
                type="button"
                disabled={busy}
                variant="outline"
                onClick={async () => {
                  try {
                    await storage(user, null);
                    remember(undefined);
                    set("Local copy deleted");
                  } catch {
                    set("Could not delete local copy");
                  }
                }}
              >
                Delete local copy
              </Button>
            </>
          )}
        </div>
        {saved && (
          <p>
            Saved · {saved.data.text.slice(0, 140)}{" "}
            {saved.data.location.point?.join(", ")}
          </p>
        )}
        <p role="status">
          {saved && !online
            ? "Waiting for connection · Not delivered"
            : status || (saved ? "Saved locally · Not delivered" : "")}
        </p>
      </div>
    </details>
  );
}
