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
import { journey } from "@/lib/route";
const useViewport = create<{ bounds: string; set: (b: string) => void }>(
  (set) => ({ bounds: "", set: (bounds) => set({ bounds }) }),
);
const token = process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN;
type Props = {
  picker?: boolean;
  focus?: Point;
  onPick?: (p: Point) => void;
  resources?: Resource[];
  incident?: Incident;
  simulation?: boolean;
};
export default function Atlas({
  picker,
  focus,
  onPick,
  resources,
  incident,
  simulation,
}: Props) {
  const router = useRouter();
  const live = !picker && !incident;
  const { bounds, set } = useViewport();
  const map = useRef<MapRef>(null);
  const { data, error } = useData<Incident[]>(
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
    if (lng != null && lat != null)
      map.current?.flyTo({ center: [lng, lat], zoom: 14 });
  }, [lng, lat]);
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
    <div className="stack">
      {live && (
        <>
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
          <div className="actions">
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
        </>
      )}
      {!token ? (
        <small>
          Interactive map unavailable. Configure
          NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN.
        </small>
      ) : (
        <div
          style={{
            height: live ? 530 : 320,
            borderRadius: 15,
            overflow: "hidden",
          }}
        >
          <MapView
            ref={map}
            mapboxAccessToken={token}
            initialViewState={
              initial ?? {
                longitude: focus?.[0] ?? 78.9,
                latitude: focus?.[1] ?? 21.2,
                zoom: focus ? 14 : 3.6,
                pitch: simulation ? 55 : 25,
              }
            }
            mapStyle={
              process.env.NEXT_PUBLIC_MAPBOX_STYLE_URL ||
              "mapbox://styles/mapbox/standard"
            }
            onLoad={() => {
              saveView();
              if (simulation)
                map.current
                  ?.getMap()
                  .addModel(
                    "rescue",
                    new URL("/rescue.gltf", window.location.href).href,
                  );
              loaded(true);
            }}
            onMoveEnd={saveView}
            interactiveLayerIds={live ? ["dots", "clusters"] : undefined}
            onClick={(e) => {
              const p: Point = [e.lngLat.lng, e.lngLat.lat];
              onPick?.(p);
              if (simulation && focus) {
                start(p);
                route(undefined);
                play(false);
                move(0);
              }
              const f = e.features?.[0];
              if (f?.properties?.id)
                router.push("/dashboard/admin/incidents/" + f.properties.id);
              else if (f)
                map.current?.easeTo({
                  center: p,
                  zoom: (map.current?.getZoom() ?? 5) + 2,
                });
            }}
          >
            <NavigationControl />
            {live && (
              <>
                <Source
                  id="density"
                  type="geojson"
                  data={{ type: "FeatureCollection", features }}
                >
                  {category.options.map((c) => (
                    <Layer
                      key={c}
                      id={"heat-" + c}
                      type="heatmap"
                      filter={["==", ["get", "category"], c]}
                      paint={{
                        "heatmap-radius": 40,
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
            {focus && (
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
                      {r.name}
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
      {live && (
        <div className="panel stack">
          {error?.message}
          <h3>Location pending</h3>
          {filtered
            .filter((i) => !i.point)
            .map((i) => (
              <Link key={i.id} href={"/dashboard/admin/incidents/" + i.id}>
                {i.title} • {i.urgency}
              </Link>
            ))}
          <h3>Located incidents</h3>
          {filtered
            .filter((i) => i.point)
            .map((i) => (
              <Link key={i.id} href={"/dashboard/admin/incidents/" + i.id}>
                {i.title} · {i.urgency}
              </Link>
            ))}
        </div>
      )}
    </div>
  );
}
