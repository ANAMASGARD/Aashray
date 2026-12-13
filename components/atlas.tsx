"use client";
import { useRouter } from "next/navigation";
import MapView, {
  Layer,
  Marker,
  Source,
  NavigationControl,
  type MapRef,
} from "react-map-gl/mapbox";
import "mapbox-gl/dist/mapbox-gl.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { create } from "zustand";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "./ui/button";
import { api, useData } from "./client";
import {
  category,
  colors,
  urgency,
  verification,
  type Incident,
  type Resource,
  type Point,
} from "@/lib/domain";
import { needFor } from "@/lib/facilities";
import { useAssistance, AssistancePanel } from "./assistance";
import {
  Facilities,
  MapTools,
  Arrival,
  models,
  prepare,
  satellite,
  framePadding,
} from "./scene";
import { journey } from "@/lib/route";
const useViewport = create<{ bounds: string; set: (b: string) => void }>(
  (set) => ({ bounds: "", set: (bounds) => set({ bounds }) }),
);
const token = process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN;
type Props = {
  command?: "public" | "reporter" | "admin";
  focus?: Point;
  onPick?: (p: Point) => void;
  resources?: Resource[];
  incident?: Incident;
  simulation?: boolean;
};
export default function Atlas({
  command,
  focus,
  onPick,
  resources,
  incident,
  simulation,
}: Props) {
  const router = useRouter();
  const live = command === "admin";
  const clientView = !!command && !live;
  const help = useAssistance(
    command === "reporter",
    clientView ? focus : undefined,
    clientView && incident ? needFor(incident.category) : undefined,
  );
  const place = help.chosen ?? help.places[0];
  const [flat, setFlat] = useState(false);
  const [mapError, setError] = useState("");
  const [density, showHeat] = useState(true);
  const { bounds, set } = useViewport();
  const map = useRef<MapRef>(null);
  const { data, error, isPending } = useData<Incident[]>(
    "maps/incidents?bounds=" + bounds,
    live,
  );
  const [cat, filter] = useState(""),
    [level, urg] = useState(""),
    [state, verify] = useState(""),
    [hours, range] = useState(0);
  const [origin, start] = useState<Point>(),
    [path, route] = useState<Point[]>(),
    [playing, play] = useState(false),
    [progress, move] = useState(0),
    [ready, loaded] = useState(false);
  const [since, cutoff] = useState(0);
  const filtered = (data ?? []).filter(
    (i) =>
      (!cat || i.category === cat) &&
      (!level || i.urgency === level) &&
      (!state || i.verification === state) &&
      (!hours || Date.parse(i.created_at) > since),
  );
  const features = filtered.flatMap((i) =>
    i.point
      ? [
          {
            type: "Feature" as const,
            geometry: { type: "Point" as const, coordinates: i.point },
            properties: {
              id: i.id,
              category: i.category,
              color: colors[i.category],
              label: i.urgency,
              weight: Math.min(3, Math.max(1, Number(i.total) || 1)),
            },
          },
        ]
      : [],
  );
  const interpolate = useMemo(() => (path ? journey(path) : null), [path]);
  const vehicle = interpolate?.(progress);
  const [initial] = useState(() =>
    live
      ? JSON.parse(sessionStorage.getItem("aashray.viewport") || "null")
      : null,
  );
  const [lng, lat] = focus ?? [];
  useEffect(() => {
    if (!clientView && lng != null && lat != null)
      map.current?.flyTo({ center: [lng, lat], zoom: 14 });
  }, [lng, lat, clientView]);
  const pin = help.point,
    selected = help.chosen,
    first = help.places[0];
  useEffect(() => {
    const m = map.current;
    if (!ready || !m || !pin) return;
    if (selected)
      m.flyTo({
        center: selected.point,
        zoom: 15.8,
        pitch: flat ? 0 : 57,
        duration: 1100,
      });
    else if (first)
      m.fitBounds([pin, first.point], {
        maxZoom: 15.3,
        padding: framePadding(m),
        retainPadding: false,
        pitch: flat ? 0 : 48,
        duration: 1400,
      });
    else
      m.flyTo({ center: pin, zoom: 14, pitch: flat ? 0 : 50, duration: 1650 });
  }, [pin, selected, first, ready, flat]);
  useEffect(() => {
    if (!playing) return;
    let frame = 0,
      last = performance.now();
    function tick(now: number) {
      const delta = (now - last) / 30000;
      last = now;
      move((p) => Math.min(1, p + delta));
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing]);
  useEffect(() => {
    if (progress >= 1) queueMicrotask(() => play(false));
  }, [progress]);
  async function directions(from: Point, to: Point) {
    try {
      const p = await api<Point[]>("maps/directions", {
        origin: from,
        destination: to,
        simulation: simulation ? incident?.id : undefined,
      });
      route(p);
      move(0);
      play(false);
      map.current?.fitBounds([from, to], { padding: 70, maxZoom: 17 });
    } catch (e) {
      toast.error(String(e));
    }
  }
  function saveView() {
    const m = map.current;
    if (!m || !live) return;
    const b = m.getBounds();
    if (!b) return;
    set([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()].join(","));
    const c = m.getCenter();
    sessionStorage.setItem(
      "aashray.viewport",
      JSON.stringify({
        latitude: c.lat,
        longitude: c.lng,
        zoom: m.getZoom(),
        pitch: m.getPitch(),
        bearing: m.getBearing(),
      }),
    );
  }
  return (
    <div className={command ? "command-layout" : "stack"}>
      {clientView && <AssistancePanel help={help} />}
      {live && (
        <section className="assistance monitor stack">
          <h1>Incident map</h1>
          <p>
            {isPending
              ? "Loading reports…"
              : `AI-triaged reports · ${filtered.filter((i) => i.point).length} incidents in view`}
          </p>
          <Button
            variant={density ? "default" : "outline"}
            aria-pressed={density}
            onClick={() => showHeat(!density)}
          >
            Report heatmap {density ? "on" : "off"}
          </Button>
          <div className="actions">
            {[
              [category.options, filter, "Category"],
              [urgency.options, urg, "Urgency"],
              [verification.options, verify, "Verification"],
            ].map(([values, change, name]) => (
              <select
                key={String(name)}
                aria-label={String(name)}
                onChange={(e) =>
                  (change as (s: string) => void)(e.target.value)
                }
              >
                <option value="">{String(name)}</option>
                {(values as string[]).map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            ))}
            <select
              aria-label="Time range"
              onChange={(e) => {
                range(Number(e.target.value));
                cutoff(Date.now() - Number(e.target.value) * 3600000);
              }}
            >
              <option value="0">All time</option>
              <option value="2">2 hours</option>
              <option value="24">24 hours</option>
              <option value="168">7 days</option>
            </select>
          </div>
          <div className="heat-key">
            {category.options.map((c) => (
              <small key={c}>
                <span style={{ color: colors[c] }}>●</span> {c}
              </small>
            ))}
          </div>
          <small>
            Density reflects reported incidents. It does not predict risk or
            define disaster boundaries.
          </small>
          {error && <p role="alert">{error.message}</p>}
          <h3>Located incidents</h3>
          {!isPending && !filtered.some((i) => i.point) && (
            <small>No matching pins in view.</small>
          )}
          {filtered
            .filter((i) => i.point)
            .map((i) => (
              <div key={i.id} className="located">
                <button
                  onClick={() =>
                    map.current?.flyTo({
                      center: i.point!,
                      zoom: 14.7,
                      pitch: flat ? 0 : 45,
                    })
                  }
                >
                  {i.title} · {i.urgency}
                </button>
                <Link href={"/dashboard/admin/incidents/" + i.id}>
                  Review ↗
                </Link>
              </div>
            ))}
          <h3>Location pending</h3>
          {!isPending && !filtered.some((i) => !i.point) && (
            <small>No pending locations.</small>
          )}
          {filtered
            .filter((i) => !i.point)
            .map((i) => (
              <Link key={i.id} href={"/dashboard/admin/incidents/" + i.id}>
                {i.title} · {i.urgency}
              </Link>
            ))}
        </section>
      )}
      {!token ? (
        <small>
          Interactive map unavailable. Configure
          NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN.
        </small>
      ) : (
        <div className={command ? "globe" : "inset-map"}>
          <MapView
            ref={map}
            mapboxAccessToken={token}
            initialViewState={
              initial ?? {
                longitude: focus?.[0] ?? 78.9,
                latitude: focus?.[1] ?? 21.2,
                zoom: focus
                  ? 14
                  : command
                    ? window.innerWidth < 650
                      ? 0.84
                      : 1.55
                    : 3.6,
                pitch: simulation ? 55 : command ? 0 : 25,
              }
            }
            mapStyle={satellite}
            projection={flat ? "mercator" : "globe"}
            maxPitch={flat ? 0 : 70}
            onError={(event) => {
              if (!ready && !map.current?.isStyleLoaded())
                setError(
                  event.error.message.includes("WebGL")
                    ? "WebGL is unavailable. Enable hardware acceleration to see the map."
                    : "Satellite map unavailable. Check your connection or Mapbox access.",
                );
            }}
            onLoad={() => {
              saveView();
              if (map.current)
                prepare(
                  map.current,
                  clientView ? models : simulation ? ["rescue"] : [],
                );
              setError("");
              loaded(true);
            }}
            onMoveEnd={saveView}
            interactiveLayerIds={live ? ["dots", "clusters"] : undefined}
            onClick={(e) => {
              const p: Point = [e.lngLat.lng, e.lngLat.lat];
              if (clientView) help.pin([e.lngLat.wrap().lng, p[1]]);
              onPick?.(p);
              if (simulation && focus) {
                start(p);
                route(undefined);
                play(false);
                move(0);
              }
              const f = e.features?.[0];
              if (live && f?.properties?.id)
                router.push("/dashboard/admin/incidents/" + f.properties.id);
              else if (live && f)
                map.current?.easeTo({
                  center: p,
                  zoom: (map.current?.getZoom() ?? 5) + 2,
                });
            }}
          >
            <NavigationControl />
            {clientView && ready && (
              <Facilities camera={map} help={help} flat={flat} />
            )}
            {clientView && ready && pin && place && (
              <Arrival
                key={place.id + ":" + pin.join(",")}
                camera={map}
                from={place}
                to={pin}
                flat={flat}
              />
            )}

            {live && (
              <>
                <Source
                  id="density"
                  type="geojson"
                  data={{ type: "FeatureCollection", features }}
                >
                  {density &&
                    category.options.map((c) => (
                      <Layer
                        key={c}
                        id={"heat-" + c}
                        type="heatmap"
                        filter={["==", ["get", "category"], c]}
                        paint={{
                          "heatmap-radius": 50,
                          "heatmap-weight": ["get", "weight"],
                          "heatmap-opacity": 0.66,
                          "heatmap-color": [
                            "interpolate",
                            ["linear"],
                            ["heatmap-density"],
                            0,
                            "rgba(0,0,0,0)",
                            0.4,
                            colors[c],
                            1,
                            colors[c],
                          ],
                        }}
                      />
                    ))}
                </Source>
                <Source
                  id="points"
                  type="geojson"
                  cluster
                  clusterRadius={44}
                  clusterMaxZoom={14}
                  data={{ type: "FeatureCollection", features }}
                >
                  <Layer
                    type="circle"
                    id="clusters"
                    filter={["has", "point_count"]}
                    paint={{ "circle-radius": 19, "circle-color": "#123d38" }}
                  />
                  <Layer
                    type="symbol"
                    id="counts"
                    filter={["has", "point_count"]}
                    layout={{
                      "text-field": ["get", "point_count_abbreviated"],
                      "text-size": 13,
                    }}
                    paint={{ "text-color": "white" }}
                  />
                  <Layer
                    type="circle"
                    id="dots"
                    filter={["!", ["has", "point_count"]]}
                    paint={{
                      "circle-color": ["get", "color"],
                      "circle-radius": 9,
                      "circle-stroke-color": "white",
                      "circle-stroke-width": 2,
                    }}
                  />
                  <Layer
                    type="symbol"
                    id="urgencies"
                    filter={["!", ["has", "point_count"]]}
                    layout={{
                      "text-field": ["get", "label"],
                      "text-offset": [0, 1.6],
                      "text-size": 12,
                    }}
                    paint={{ "text-halo-color": "white", "text-halo-width": 2 }}
                  />
                </Source>
              </>
            )}
            {focus && !clientView && (
              <Marker
                longitude={focus[0]}
                latitude={focus[1]}
                color="#cd4430"
              />
            )}
            {origin && (
              <Marker
                longitude={origin[0]}
                latitude={origin[1]}
                color="#197665"
              />
            )}
            {resources?.map(
              (r) =>
                r.point && (
                  <Marker
                    key={r.id}
                    longitude={r.point[0]}
                    latitude={r.point[1]}
                  >
                    <button
                      type="button"
                      className="facility"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (focus && r.point) void directions(focus, r.point);
                        else toast.info("Select a starting point first.");
                      }}
                    >
                      {r.name} · {r.freshness ?? "Unknown"}
                    </button>
                  </Marker>
                ),
            )}
            {path && (
              <Source
                type="geojson"
                data={{ type: "LineString", coordinates: path }}
              >
                <Layer
                  type="line"
                  paint={{ "line-color": "#1269ed", "line-width": 5 }}
                />
              </Source>
            )}
            {vehicle && ready && (
              <Source
                type="geojson"
                data={{ type: "Point", coordinates: vehicle.point }}
              >
                <Layer
                  type="model"
                  layout={{ "model-id": "rescue" }}
                  paint={{
                    "model-scale": [4, 4, 4],
                    "model-rotation": [0, 0, vehicle.heading],
                  }}
                />
              </Source>
            )}
          </MapView>
          {command && (
            <MapTools
              camera={map}
              help={clientView ? help : undefined}
              flat={flat}
              toggle={(next) => {
                setFlat(next);
                map.current?.easeTo({
                  pitch: next || (map.current?.getZoom() ?? 0) < 6 ? 0 : 48,
                  bearing: 0,
                });
              }}
            />
          )}
          {mapError && (
            <div className="map-error" role="alert">
              {mapError}
            </div>
          )}
        </div>
      )}
      {simulation && token && (
        <div className="panel stack">
          <b>Simulated Rescue Tracking</b>
          <small>
            Select a starting point on the map. This simulation does not
            dispatch a vehicle.
          </small>
          <div className="actions">
            <Button
              disabled={!origin}
              onClick={() => origin && focus && directions(origin, focus)}
            >
              Calculate route
            </Button>
            <Button
              disabled={!path || progress >= 1}
              onClick={() => play(!playing)}
            >
              {playing ? "Pause" : "Play"}
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                move(0);
                play(false);
              }}
            >
              Reset
            </Button>
            {progress === 1
              ? "Simulated arrival"
              : Math.floor(progress * 100) + "%"}
          </div>
        </div>
      )}
      {resources && token && (
        <small>
          Select your starting point, then a facility to see directions.
        </small>
      )}
      {path && (
        <small>
          Suggested roads may be closed or unsafe. Follow local authorities.
        </small>
      )}
    </div>
  );
}
