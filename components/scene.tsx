"use client";
import gsap from "gsap";
import { useEffect, useState, useMemo, useRef, type RefObject } from "react";
import { Layer, Marker, Source, type MapRef } from "react-map-gl/mapbox";
import {
  Box,
  Crosshair,
  Globe2,
  Layers,
  Map as FlatMap,
  Pause,
  Play,
  RotateCcw,
  X,
} from "lucide-react";
import { z } from "zod";
import { Button } from "./ui/button";
import { coordinate, type Point } from "@/lib/domain";
import { needs, type Facility } from "@/lib/facilities";
import type { Assistance } from "./assistance";
import { journey } from "@/lib/route";
import { toast } from "sonner";
import { distance } from "@turf/distance";

const configured = process.env.NEXT_PUBLIC_MAPBOX_STYLE_URL;
export const satellite =
  !configured || configured === "mapbox://styles/mapbox/standard"
    ? "mapbox://styles/mapbox/satellite-streets-v12"
    : configured;
type Camera = RefObject<MapRef | null>;
// A Mercator world is 512px across at zoom zero. Its globe diameter is
// roughly world size / pi. Reserve extra room for atmosphere and controls.
export function globeZoom(width: number, height: number, controls: boolean) {
  const space = Math.min(width * 0.88, height * (controls ? 0.76 : 0.85));
  return Math.max(-1, Math.log2((Math.max(space, 1) * Math.PI) / 512));
}
export function prepare(m: MapRef, models: string[]) {
  const map = m.getMap();
  map.setFog({
    color: "rgb(196,218,248)",
    "high-color": "rgb(42,98,218)",
    "horizon-blend": 0.04,
    "space-color": "rgb(4,8,23)",
    "star-intensity": 0.85,
  });
  if (map.getSource("composite")) {
    const labels = map.getStyle().layers.find((l) => l.type === "symbol");
    map.addLayer(
      {
        id: "city-buildings",
        type: "fill-extrusion",
        source: "composite",
        "source-layer": "building",
        minzoom: 14.5,
        filter: ["==", "extrude", "true"],
        paint: {
          "fill-extrusion-color": "#e1e5ee",
          "fill-extrusion-opacity": 0.63,
          "fill-extrusion-height": [
            "interpolate",
            ["linear"],
            ["zoom"],
            14.5,
            0,
            16,
            ["get", "height"],
          ],
          "fill-extrusion-base": [
            "interpolate",
            ["linear"],
            ["zoom"],
            14.5,
            0,
            16,
            ["get", "min_height"],
          ],
        },
      },
      labels?.id,
    );
  }
  for (const name of models)
    map.addModel(name, new URL("/" + name + ".gltf", location.href).href);
}
export function MapTools({
  camera,
  help,
  flat,
  toggle,
}: {
  camera: Camera;
  help?: Assistance;
  flat: boolean;
  toggle: (v: boolean) => void;
}) {
  const [legend, show] = useState(false);
  return (
    <>
      <div className="map-tools">
        {help && (
          <Button variant="outline" size="sm" onClick={help.locateMe}>
            <Crosshair />
            Use my location
          </Button>
        )}
        <Button
          variant="outline"
          size="icon"
          aria-label="Reset globe"
          title="Reset globe"
          onClick={() =>
            camera.current?.flyTo({
              center: [78, 22],
              zoom: globeZoom(
                camera.current.getContainer().clientWidth,
                camera.current.getContainer().clientHeight,
                true,
              ),
              bearing: 0,
              pitch: 0,
              duration: 1350,
            })
          }
        >
          <Globe2 />
        </Button>
      </div>
      <div className="view-switch">
        <button aria-pressed={!flat} onClick={() => toggle(false)}>
          <Box />
          3D view
        </button>
        <button aria-pressed={flat} onClick={() => toggle(true)}>
          <FlatMap />
          2D map
        </button>
        <button aria-expanded={legend} onClick={() => show(!legend)}>
          <Layers />
          Legend
        </button>
      </div>
      {legend && (
        <div className="map-key">
          {help ? (
            <>
              <b>Nearby services</b>
              <span>Blue pin · Your selected point</span>
              <span>Number · Distance rank</span>
              <span>Buildings · Illustrative models</span>
              <span>Blue route · Simulation only</span>
            </>
          ) : (
            <>
              <b>Incident density</b>
              <span>Glow · Reports by category</span>
              <span>Numbers · Grouped incidents</span>
              <span>Dot · Individual incident</span>
            </>
          )}
        </div>
      )}
    </>
  );
}

function buildingScale(
  height: number,
): import("mapbox-gl").ExpressionSpecification {
  return [
    "interpolate",
    ["exponential", 0.5],
    ["zoom"],
    10,
    ["literal", [118, 118, 118 * height]],
    17,
    ["literal", [1, 1, height]],
  ];
}
export function framePadding(m: MapRef) {
  const { clientWidth: w, clientHeight: h } = m.getContainer();
  return {
    top: Math.min(145, h * 0.3),
    bottom: Math.min(185, h * 0.33),
    left: Math.min(88, w * 0.21),
    right: Math.min(88, w * 0.21),
  };
}
// Model dimensions use metres. Scale down as the camera approaches street level.
export function Facilities({
  help,
  flat,
  camera,
}: {
  help: Assistance;
  flat: boolean;
  camera: Camera;
}) {
  const { places, point, chosen, choose } = help;
  // Grow the buildings from their foundations after the camera zooms in.
  useEffect(() => {
    const map = camera.current?.getMap();
    if (
      !map ||
      flat ||
      !places.length ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const state = { height: 0.02 };
    const grow = gsap.to(state, {
      height: 1,
      duration: 0.85,
      ease: "power2.out",
      paused: true,
      onUpdate() {
        if (map.getLayer("rescue-buildings"))
          map.setPaintProperty(
            "rescue-buildings",
            "model-scale",
            buildingScale(state.height),
          );
      },
    });
    const enter = () => {
      grow.restart();
    };
    map.once("moveend", enter);
    return () => {
      grow.kill();
      map.off("moveend", enter);
      if (map.getLayer("rescue-buildings"))
        map.setPaintProperty(
          "rescue-buildings",
          "model-scale",
          buildingScale(1),
        );
    };
  }, [camera, flat, places]);
  return (
    <>
      {point && (
        <Marker longitude={point[0]} latitude={point[1]}>
          <span className="my-pin" title="Selected location" />
        </Marker>
      )}
      {!!places.length && !flat && (
        <Source
          id="campuses"
          type="geojson"
          data={{
            type: "FeatureCollection",
            features: places.map((p) => ({
              type: "Feature",
              geometry: { type: "Point", coordinates: p.point },
              properties: { model: p.model },
            })),
          }}
        >
          <Layer
            id="rescue-buildings"
            type="model"
            minzoom={10}
            layout={{ "model-id": ["get", "model"] }}
            paint={{
              "model-scale": buildingScale(1),
              "model-scale-transition": { duration: 0 },
              "model-rotation": [0, 0, 25],
              "model-emissive-strength": 0.35,
            }}
          />
        </Source>
      )}
      {places.map((p, i) => (
        <Marker
          key={p.id}
          longitude={p.point[0]}
          latitude={p.point[1]}
          anchor="bottom"
          offset={[0, flat ? 0 : -56]}
          style={{ zIndex: (chosen ?? places[0])?.id === p.id ? 3 : 1 }}
        >
          <button
            className="map-label"
            aria-label={"Focus " + p.name}
            title={p.name + " · " + (p.freshness ?? "Availability unknown")}
            onClick={(e) => {
              e.stopPropagation();
              choose({ ...p });
            }}
          >
            <b>{i + 1}</b>
            {(chosen ?? places[0])?.id === p.id && (
              <span>
                {p.freshness && p.freshness + " · "}
                {p.name}
              </span>
            )}
          </button>
        </Marker>
      ))}
    </>
  );
}
export const models = [
  ...Object.values(needs).map((n) => n.model),
  "rescue",
  "relief",
];

export function Arrival({
  camera,
  from,
  to,
  flat,
}: {
  camera: Camera;
  from: Facility;
  to: Point;
  flat: boolean;
}) {
  const [route, set] = useState<Point[]>();
  const [progress, move] = useState(0);
  const [playing, play] = useState(false);
  const [busy, wait] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  const ambulance = from.model === "hospital";
  async function start() {
    const controller = new AbortController();
    pending.current = controller;
    wait(true);
    try {
      const res = await fetch(
        `https://api.mapbox.com/directions/v5/mapbox/driving/${from.point.join(",")};${to.join(",")}?geometries=geojson&overview=full&access_token=${encodeURIComponent(process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN!)}`,
        {
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(12000),
          ]),
          cache: "no-store",
        },
      );
      if (!res.ok) throw Error();
      const path = z
        .array(coordinate)
        .min(2)
        .parse((await res.json()).routes?.[0]?.geometry?.coordinates);
      if (
        distance(path[0], from.point) > 0.5 ||
        distance(path.at(-1)!, to) > 0.5
      )
        throw Error();
      if (controller.signal.aborted) return;
      const xs = path.map((p) => p[0]),
        ys = path.map((p) => p[1]);
      camera.current?.fitBounds(
        [
          [Math.min(...xs), Math.min(...ys)],
          [Math.max(...xs), Math.max(...ys)],
        ],
        {
          padding: camera.current ? framePadding(camera.current) : 80,
          retainPadding: false,
          pitch: flat ? 0 : 48,
          maxZoom: 16,
          duration: 900,
        },
      );
      set(path);
      move(0);
      play(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    } catch {
      if (!controller.signal.aborted)
        toast.error("No nearby driving route available. Try another listing.");
    } finally {
      wait(false);
    }
  }
  const tween = useRef<gsap.core.Tween | null>(null);
  useEffect(() => {
    if (!route) return;
    const state = { position: 0 };
    const motion = gsap.to(state, {
      position: 1,
      duration: 20,
      ease: "sine.inOut",
      paused: true,
      onUpdate: () => move(state.position),
      onComplete: () => play(false),
    });
    tween.current = motion;
    return () => {
      motion.kill();
      tween.current = null;
    };
  }, [route]);
  useEffect(() => {
    if (playing) tween.current?.resume();
    else tween.current?.pause();
  }, [playing, route]);
  const interpolate = useMemo(() => route && journey(route), [route]);
  const vehicle = interpolate?.(progress);
  return (
    <>
      {route && vehicle && (
        <>
          <Source
            id="arrival-road"
            type="geojson"
            data={{ type: "LineString", coordinates: route }}
          >
            <Layer
              id="road-edge"
              type="line"
              paint={{ "line-color": "#fff", "line-width": 8 }}
            />
            <Layer
              id="road"
              type="line"
              paint={{ "line-color": "#1e68ec", "line-width": 5 }}
            />
          </Source>
          <Source
            id="arrival-position"
            type="geojson"
            data={{ type: "Point", coordinates: vehicle.point }}
          >
            <Layer
              id="vehicle-halo"
              type="circle"
              paint={{
                "circle-color": ambulance ? "#dc2626" : "#10a971",
                "circle-radius": flat ? 9 : 18,
                "circle-stroke-color": "#fff",
                "circle-stroke-width": 2,
                "circle-opacity": flat ? 1 : 0.25,
              }}
            />
            {!flat && (
              <Layer
                id="arrival-vehicle"
                type="model"
                layout={{ "model-id": ambulance ? "rescue" : "relief" }}
                paint={{
                  "model-scale": [
                    "interpolate",
                    ["exponential", 0.5],
                    ["zoom"],
                    10,
                    ["literal", [550, 550, 550]],
                    18,
                    ["literal", [2, 2, 2]],
                  ],
                  "model-translation": [0, 0, 4],
                  "model-rotation": [0, 0, vehicle.heading],
                  "model-emissive-strength": 0.5,
                }}
              />
            )}
          </Source>
        </>
      )}
      <div className="playback" onClick={(e) => e.stopPropagation()}>
        {route ? (
          <>
            <b>
              Simulation ·{" "}
              {progress >= 1 ? "Arrived" : Math.floor(progress * 100) + "%"}
            </b>
            <Button
              size="sm"
              onClick={() => {
                if (progress >= 1) {
                  move(0);
                  tween.current?.restart();
                }
                play(progress >= 1 || !playing);
              }}
            >
              {progress >= 1 ? (
                <>
                  <RotateCcw />
                  Replay
                </>
              ) : playing ? (
                <>
                  <Pause />
                  Pause
                </>
              ) : (
                <>
                  <Play />
                  {progress === 0 ? "Play" : "Resume"}
                </>
              )}
            </Button>
            <button
              aria-label="End simulation"
              onClick={() => {
                play(false);
                set(undefined);
                move(0);
              }}
            >
              <X size={16} />
            </button>
          </>
        ) : (
          <Button size="sm" disabled={busy} onClick={start}>
            <Play />
            {busy
              ? "Finding route…"
              : ambulance
                ? "Simulate ambulance"
                : "Simulate relief vehicle"}
          </Button>
        )}
        <small>No dispatch · From {from.name}</small>
      </div>
    </>
  );
}
