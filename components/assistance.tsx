"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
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
import { toast } from "sonner";
import { api } from "./client";
import { gps } from "./report";
import { Button } from "./ui/button";
import { needs, nearby, type Need, type Facility } from "@/lib/facilities";
import type { Point, Resource } from "@/lib/domain";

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
  function pin(p: Point, source: "gps" | "manual" = "manual") {
    locate(p);
    sourceIs(source);
    choose(undefined);
  }
  function change(n?: Need) {
    select(n);
    choose(undefined);
  }
  function locateMe() {
    gps((p) => pin(p, "gps"));
  }
  return {
    signedIn,
    point,
    source,
    need,
    chosen,
    choose,
    pin,
    change,
    locateMe,
    query,
    places: query.data?.places ?? [],
  };
}
export type Assistance = ReturnType<typeof useAssistance>;

export function AssistancePanel({ help }: { help: Assistance }) {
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
  const router = useRouter();
  function review() {
    try {
      sessionStorage.setItem(
        "aashray.review",
        JSON.stringify({
          text: story,
          point,
          source,
          expires: Date.now() + 600000,
        }),
      );
    } catch {
      return toast.error(
        "Browser storage unavailable. Open New report to enter details.",
      );
    }
    router.push("/dashboard/reporter/report");
  }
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
              {help.signedIn ? (
                <h1>How can we help?</h1>
              ) : (
                <h2>How can we help?</h2>
              )}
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
        <Button asChild variant="destructive" size="lg">
          <Link
            href="/dashboard/reporter/voice"
            onClick={() =>
              sessionStorage.setItem("aashray.live", String(Date.now()))
            }
          >
            <Mic />
            Start voice report
          </Link>
        </Button>
        <div className="story">
          <textarea
            aria-label="Emergency report"
            maxLength={5000}
            placeholder="Describe what’s happening…"
            value={story}
            onChange={(e) => write(e.target.value)}
          />
          <Button size="sm" disabled={!story.trim()} onClick={review}>
            Review <ArrowRight />
          </Button>
        </div>
      </div>
    </section>
  );
}
