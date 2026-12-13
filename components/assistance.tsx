"use client";
import { useState } from "react";
import dynamic from "next/dynamic";
import { SignInButton } from "@clerk/nextjs";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  Crosshair,
  Flame,
  HeartPulse,
  House,
  Mic,
  ShieldCheck,
  MapPin,
  Navigation,
  RadioTower,
} from "lucide-react";

import { api } from "./client";
import { gps } from "./gps";
import { Button } from "./ui/button";
import { needs, nearby, type Need, type Facility } from "@/lib/facilities";
import type { Point, Resource } from "@/lib/domain";

const LiveVoice = dynamic(() => import("./live-voice"), {
  ssr: false,
  loading: () => <p role="status">Opening Gemini Live…</p>,
});
const Report = dynamic(() => import("./report").then((m) => m.Report), {
  loading: () => <p role="status">Opening draft…</p>,
});

const icons = {
  hospital: HeartPulse,
  police_station: ShieldCheck,
  fire_station: Flame,
  homeless_shelter: House,
};
const token = process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN;
export function useAssistance(
  signedIn: boolean,
  initialPoint?: Point,
  initialNeed?: Need,
) {
  const [point, locate] = useState<Point | undefined>(initialPoint);
  const [need, select] = useState<Need | undefined>(initialNeed);
  const [chosen, choose] = useState<Facility>();
  const [accuracyMeters, setAccuracy] = useState<number>();
  const [source, sourceIs] = useState<"gps" | "manual">("manual");
  const query = useQuery({
    queryKey: ["services", need, point, signedIn],
    enabled: !!point && !!need,
    gcTime: 0,
    staleTime: 60000,
    refetchOnWindowFocus: false,
    retry: false,
    queryFn: async ({ signal }) => {
      if (!point || !need) throw Error("Choose a location and service.");
      const params = new URLSearchParams({
        proximity: point.join(","),
        access_token: token ?? "",
        language: "en",
        limit: "25",
      });
      const [listings, directory] = await Promise.allSettled([
        token
          ? fetch(
              "https://api.mapbox.com/search/searchbox/v1/category/" +
                need +
                "?" +
                params,
              {
                signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
                cache: "no-store",
              },
            ).then(async (r) => {
              if (!r.ok) throw Error();
              const data = await r.json();
              if (!Array.isArray(data.features)) throw Error();
              return data.features as unknown[];
            })
          : Promise.reject(),
        signedIn
          ? api<Resource[]>(
              "maps/resources?point=" + point.join(","),
              undefined,
              "GET",
              signal,
            )
          : Promise.resolve([]),
      ]);
      return {
        places: nearby(
          need,
          point,
          listings.status === "fulfilled" ? listings.value : [],
          directory.status === "fulfilled" ? directory.value : [],
        ),
        warning:
          listings.status === "rejected"
            ? "Mapbox search unavailable."
            : directory.status === "rejected"
              ? "Verified directory unavailable."
              : "",
      };
    },
  });
  function pin(
    p: Point,
    source: "gps" | "manual" = "manual",
    accuracy?: number,
  ) {
    locate(p);
    setAccuracy(accuracy);
    sourceIs(source);
    choose(undefined);
  }
  function change(n?: Need) {
    select(n);
    choose(undefined);
  }
  function locateMe() {
    gps((p, accuracy) => pin(p, "gps", accuracy));
  }
  return {
    signedIn,
    accuracyMeters,
    point,
    source,
    need,
    chosen,
    choose,
    pin,
    clearPin: () => {
      locate(undefined);
      setAccuracy(undefined);
      choose(undefined);
      sourceIs("manual");
    },
    change,
    locateMe,
    query,
    places: query.data?.places ?? [],
  };
}
export type Assistance = ReturnType<typeof useAssistance>;

export function AssistancePanel({
  help,
  user,
}: {
  help: Assistance;
  user?: string;
}) {
  const {
    need,
    point,
    change,
    query,
    chosen,
    choose,
    places,
    locateMe,
    source,
  } = help;
  const [story, write] = useState("");
  const [mode, show] = useState<"services" | "voice" | "review" | "saved">(
    "services",
  );
  function saved() {
    show("saved");
    write("");
  }
  if (mode !== "services")
    return (
      <section
        className="assistance inline-intake"
        aria-label="Report an incident"
      >
        <div className="inline-heading">
          <button className="back-needs" onClick={() => show("services")}>
            <ArrowLeft size={17} />
            Back to services
          </button>
          <h1>
            {mode === "review"
              ? "Review report"
              : mode === "saved"
                ? "Report received"
                : "Voice report"}
          </h1>
        </div>
        <div className="intake-scroll stack" key={mode}>
          {mode === "saved" ? (
            <>
              <p role="status">
                Saved for review. No dispatch has been confirmed.
              </p>
              <Button asChild>
                <Link href="/dashboard/reporter/incidents">My incidents</Link>
              </Button>
            </>
          ) : !user ? (
            <>
              <p>
                Sign in to keep your report private. Your microphone stays off
                until you start.
              </p>
              {process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ? (
                <SignInButton mode="modal">
                  <Button>Sign in to continue</Button>
                </SignInButton>
              ) : (
                <Link href="/demo">Try the simulated demo</Link>
              )}
            </>
          ) : mode === "voice" ? (
            <LiveVoice user={user} autoStart map={help} onSaved={saved} />
          ) : (
            <Report
              user={user}
              initial={story}
              map={help}
              submitted={saved}
              source="web"
            />
          )}
        </div>
      </section>
    );
  return (
    <section className="assistance">
      <div className="service-body">
        {need ? (
          <div className="matches">
            <button className="back-needs" onClick={() => change()}>
              <ArrowLeft size={17} />
              All services
            </button>
            <h1>{needs[need].label}</h1>
            <p>
              Tap the map or use GPS. Mapbox searches near your selected point.
            </p>
            {need === "homeless_shelter" && (
              <p>
                General shelter listings may be unsuitable for earthquakes or
                floods. Check local evacuation instructions.
              </p>
            )}
            <Button variant="default" onClick={locateMe}>
              <Crosshair />
              Use my location
            </Button>
            {point && (
              <>
                <small>
                  {source === "gps" ? "My location" : "Map pin"} ·{" "}
                  {point[1].toFixed(4)}, {point[0].toFixed(4)}
                </small>
                <p role="status">
                  {query.isFetching
                    ? "Finding nearby services…"
                    : query.isError
                      ? "Search unavailable."
                      : query.data?.warning ||
                        (!places.length
                          ? "No matching listings within 50 km."
                          : "Closest results by straight-line distance. Confirm availability before travelling.")}
                </p>
                {(query.isError || query.data?.warning) && (
                  <Button variant="outline" onClick={() => query.refetch()}>
                    Retry
                  </Button>
                )}
                {places.map((p, index) => (
                  <div
                    className="match"
                    data-selected={p.id === chosen?.id}
                    key={p.id}
                  >
                    <button
                      aria-pressed={chosen?.id === p.id}
                      onClick={() => choose({ ...p })}
                    >
                      <b>{index + 1}</b>
                      <span>
                        {p.name}
                        <small>
                          {p.url
                            ? "Directory · " + p.freshness
                            : "Mapbox listing"}{" "}
                          · {p.km.toFixed(1)} km
                        </small>
                      </span>
                      <ChevronRight size={16} />
                    </button>
                    {p.id === chosen?.id && (
                      <div>
                        {p.address && <p>{p.address}</p>}
                        {p.url && (
                          <a href={p.url} target="_blank" rel="noreferrer">
                            Directory source ↗
                          </a>
                        )}
                        <a
                          href={`https://www.google.com/maps/dir/?api=1&destination=${p.point[1]},${p.point[0]}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <Navigation size={15} />
                          Directions
                        </a>
                      </div>
                    )}
                  </div>
                ))}
              </>
            )}
          </div>
        ) : (
          <>
            <div className="intro">
              <span className="pulse-mark">
                <RadioTower strokeWidth={2.2} />
              </span>
              <h1>How can we help?</h1>
              <p>
                Find nearby services or report an emergency by voice or text.
              </p>
            </div>
            <div className="needs">
              {(Object.keys(needs) as Need[]).map((key) => {
                const Icon = icons[key];
                return (
                  <Button
                    key={key}
                    data-need={key}
                    variant="outline"
                    onClick={() => change(key)}
                  >
                    <Icon />
                    {needs[key].label}
                    <ChevronRight />
                  </Button>
                );
              })}
            </div>
            {point && (
              <small className="pin-readout">
                <MapPin size={15} />
                {source === "gps" ? "My location" : "Map pin"} ·{" "}
                {point[1].toFixed(4)}, {point[0].toFixed(4)}
              </small>
            )}
          </>
        )}
      </div>
      <div className="composer">
        <Button variant="destructive" size="lg" onClick={() => show("voice")}>
          <Mic /> Start voice report
        </Button>
        <div className="story">
          <textarea
            aria-label="Emergency report"
            maxLength={5000}
            placeholder="Describe what’s happening…"
            value={story}
            onChange={(e) => write(e.target.value)}
          />
          <Button
            size="sm"
            disabled={!story.trim()}
            onClick={() => show("review")}
          >
            Review <ArrowRight />
          </Button>
        </div>
      </div>
    </section>
  );
}
