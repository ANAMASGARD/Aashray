"use client";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { MapPin, Mic, Paperclip } from "lucide-react";
import { toast } from "sonner";
import { Offline, forgetSaved } from "./offline";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";
import { Field, FieldGroup, FieldLabel } from "./ui/field";
import { api } from "./client";
import {
  reportInput,
  category,
  coordinate,
  type ReportForm,
  type Point,
} from "@/lib/domain";
const Atlas = dynamic(() => import("./atlas"), { ssr: false });
export function gps(success: (p: Point, accuracy: number) => void) {
  if (!navigator.geolocation)
    return toast.error("Location unavailable. Enter an address instead.");
  navigator.geolocation.getCurrentPosition(
    ({ coords: c }) => success([c.longitude, c.latitude], c.accuracy),
    () => toast.error("Could not access location. Enter a landmark instead."),
    { timeout: 10000, enableHighAccuracy: true },
  );
}
export function Pin({
  point,
  pick,
}: {
  point?: Point;
  pick: (p: Point, accuracy?: number) => void;
}) {
  const [value, set] = useState(point?.join(", ") ?? "");
  return (
    <div className="stack">
      <div className="actions">
        <Input
          aria-label="Longitude, latitude"
          placeholder="Longitude, latitude"
          value={value}
          onChange={(e) => set(e.target.value)}
        />
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            const p = coordinate.safeParse(
              value
                .split(",")
                .filter((x) => x.trim())
                .map(Number),
            );
            if (p.success) pick(p.data);
            else toast.error("Enter longitude, then latitude.");
          }}
        >
          Set pin
        </Button>
        <Button
          variant="outline"
          type="button"
          onClick={() =>
            gps((p, acc) => {
              set(p.join(", "));
              pick(p, acc);
            })
          }
        >
          <MapPin />
          Use GPS
        </Button>
      </div>
      <Atlas
        focus={point}
        onPick={(p) => {
          set(p.join(", "));
          pick(p);
        }}
      />
    </div>
  );
}
export function Report({
  user,
  initial,
  category: cat,
  submitted,
}: {
  user?: string;
  initial?: string;
  category?: ReportForm["category"];
  submitted?: () => void;
}) {
  const [files, setFiles] = useState<File[]>([]),
    [pending, setPending] = useState(false),
    [places, results] = useState<
      {
        geometry: { coordinates: Point };
        properties: { name: string; full_address?: string };
      }[]
    >([]);
  const [key] = useState(() => crypto.randomUUID());
  const {
    register,
    handleSubmit,
    setValue,
    control,
    getValues,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ReportForm>({
    resolver: zodResolver(reportInput),
    defaultValues: {
      text: initial ?? "",
      category: cat ?? "Unknown",
      source: initial ? "voice" : "web",
      location: { source: "unknown" },
      key,
      evidence: [],
    },
  });
  const loc = useWatch({ control, name: "location" }),
    client = useQueryClient(),
    router = useRouter();
  useEffect(() => {
    if (initial !== undefined) return;
    const raw = sessionStorage.getItem("aashray.review");
    if (!raw) return;
    sessionStorage.removeItem("aashray.review");
    try {
      const draft = JSON.parse(raw);
      if (!(draft.expires > Date.now()) || typeof draft.text !== "string")
        return;
      setValue("text", draft.text.slice(0, 5000));
      const p = coordinate.safeParse(draft.point);
      if (p.success)
        setValue("location", {
          point: p.data,
          source: draft.source === "gps" ? "gps" : "manual",
        });
    } catch {
      toast.error("Unable to restore draft.");
    }
  }, [initial, setValue]);
  function pin(point: Point, accuracyMeters?: number) {
    setValue("location", {
      ...getValues("location"),
      point,
      accuracyMeters,
      source: accuracyMeters === undefined ? "manual" : "gps",
    });
  }
  async function upload() {
    try {
      setPending(true);
      const uploaded = await Promise.all(
        files.map((f) => api<{ id: string }>("uploads", f)),
      );
      setValue(
        "evidence",
        uploaded.map((f) => f.id),
      );
    } catch (e) {
      toast.error(String(e));
      return false;
    } finally {
      setPending(false);
    }
    return true;
  }
  async function submit(data: ReportForm) {
    try {
      if (!data.location.point && data.location.address)
        data.location.source = "address";
      const res = await api<{ warning?: string }>("reports", data);
      toast.success(
        res.warning ?? "Report saved. Check your incident history for updates.",
      );
      await client.invalidateQueries();
      if (user)
        await forgetSaved(user, data.key).catch(() =>
          toast.warning("Check for a saved copy on this device."),
        );
      submitted?.();
      router.push("/dashboard/reporter/incidents");
    } catch (e) {
      toast.error(String(e));
    }
  }
  return (
    <form
      className="panel stack"
      onSubmit={async (e) => {
        e.preventDefault();
        if (files.length && !getValues("evidence").length && !(await upload()))
          return;
        await handleSubmit(submit)();
      }}
    >
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="story">What happened? · क्या हुआ?</FieldLabel>
          <Textarea
            id="story"
            rows={5}
            {...register("text")}
            placeholder="Describe the situation, people affected and any hazards…"
          />
          {errors.text && <small role="alert">{errors.text.message}</small>}
        </Field>
        <Field>
          <FieldLabel htmlFor="category">Emergency category</FieldLabel>
          <select id="category" {...register("category")}>
            {[...category.options].reverse().map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field>
          <FieldLabel htmlFor="occurred">
            When did it happen? (optional)
          </FieldLabel>
          <Input
            id="occurred"
            type="datetime-local"
            onChange={(e) =>
              setValue(
                "occurred",
                e.target.value
                  ? new Date(e.target.value).toISOString()
                  : undefined,
              )
            }
          />
          {errors.occurred?.message}
        </Field>
        <Field>
          <FieldLabel htmlFor="files">
            <Paperclip size={16} />
            Evidence · up to five files, 4 MB each
          </FieldLabel>
          <Input
            id="files"
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp,application/pdf,audio/wav,audio/mpeg,audio/ogg,audio/flac"
            onChange={(e) => {
              const items = Array.from(e.target.files ?? []);
              setValue("evidence", []);
              if (items.length > 5 || items.some((f) => f.size > 4000000)) {
                toast.error("Choose up to five files under 4 MB each.");
                e.target.value = "";
                setFiles([]);
              } else setFiles(items);
            }}
          />
          <small>
            JPEG, PNG, WebP, PDF, WAV, MP3, FLAC or Ogg. Keep audio under 30
            seconds.
          </small>
        </Field>
        <Field>
          <FieldLabel htmlFor="address">
            Incident address or landmark
          </FieldLabel>
          <div className="actions">
            <Input
              id="address"
              maxLength={300}
              {...register("location.address")}
            />
            <Button
              type="button"
              variant="outline"
              onClick={async () => {
                try {
                  results(await api("maps/geocode", { address: loc.address }));
                } catch (e) {
                  toast.error(String(e));
                }
              }}
            >
              Look up
            </Button>
          </div>
          {places.map((x) => (
            <button
              key={x.geometry.coordinates.join()}
              type="button"
              onClick={() => {
                pin(x.geometry.coordinates);
                results([]);
              }}
            >
              {x.properties.full_address ?? x.properties.name}
            </button>
          ))}
          <small>
            Use GPS only if you are at the incident. Review your pin before
            submitting.
          </small>
          <Pin key={loc.point?.join()} point={loc.point} pick={pin} />
          {loc.point && (
            <div className="between">
              Selected pin • {loc.point.map((x) => x.toFixed(5)).join(", ")}{" "}
              {loc.accuracyMeters &&
                " ±" + Math.round(loc.accuracyMeters) + " m"}
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  setValue("location", {
                    source: "unknown",
                    address: loc.address,
                  })
                }
              >
                Clear
              </Button>
            </div>
          )}
        </Field>
      </FieldGroup>
      <small>
        Your report and attachments may be processed by AI and reviewed by
        authorized administrators. Avoid unnecessary personal information.
      </small>
      {user && (
        <Offline
          user={user}
          current={getValues}
          restore={(data) => {
            reset(data);
            setFiles([]);
          }}
          sent={() => {
            reset({
              ...getValues(),
              text: "",
              location: { source: "unknown" },
              key: crypto.randomUUID(),
              evidence: [],
            });
            setFiles([]);
            void client.invalidateQueries();
          }}
        />
      )}
      <div className="between">
        {!initial && (
          <Link className="actions" href="/dashboard/reporter/voice">
            <Mic />
            Use voice
          </Link>
        )}
        <Button type="submit" size="lg" disabled={pending || isSubmitting}>
          {pending
            ? "Uploading…"
            : isSubmitting
              ? "Saving…"
              : initial
                ? "Confirm and submit report"
                : "Submit report"}
        </Button>
      </div>
    </form>
  );
}
