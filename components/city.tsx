"use client";
import { useState } from "react";
import {
  Waves,
  Flame,
  CarFront,
  ChevronLeft,
  ChevronRight,
  Ambulance,
  Layers,
} from "lucide-react";
import { motion, MotionConfig } from "motion/react";
const examples = [
  {
    category: "Flooding",
    area: "River crossing",
    icon: Waves,
    color: "#096ada",
    x: 44,
    y: 51,
    count: 2,
  },
  {
    category: "Road accident",
    area: "Central junction",
    icon: CarFront,
    color: "#e75425",
    x: 75,
    y: 34,
    count: 1,
  },
  {
    category: "Building fire",
    area: "Market district",
    icon: Flame,
    color: "#c73e40",
    x: 66,
    y: 74,
    count: 1,
  },
];
export function City({
  progress = -1,
  selected,
  onSelect,
  reportCount,
}: {
  progress?: number;
  selected?: number;
  onSelect?: (index: number) => void;
  reportCount?: number;
}) {
  const [local, setLocal] = useState(0),
    [zoom, scale] = useState(false);
  const i = selected ?? local;
  const set = onSelect ?? setLocal;
  const active = examples[i];
  const count = reportCount ?? active.count;
  return (
    <MotionConfig reducedMotion="user">
      <div className="city">
        <div
          className="city-map"
          style={{ backgroundSize: zoom ? "140%" : "cover" }}
        >
          {examples.map(({ x, y, icon: Icon, color, category }, j) => (
            <button
              key={category}
              aria-label={category}
              aria-pressed={i === j}
              className="map-pin"
              style={{ left: x + "%", top: y + "%", color }}
              onClick={() => set(j)}
            >
              <span>
                <Icon />
              </span>
            </button>
          ))}
          <motion.div
            key={i}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="map-tag"
            aria-live="polite"
            aria-atomic="true"
            style={{
              left: Math.min(active.x, 64) + "%",
              bottom: 103 - active.y + "%",
            }}
          >
            <strong>{active.category}</strong>
            <small>
              {active.area} · {count} report{count > 1 ? "s" : ""}
            </small>
          </motion.div>
          {progress >= 0 && (
            <>
              <svg
                className="route-line"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
              >
                <path
                  d={`M 8 79 L 27 68 L ${active.x} ${active.y}`}
                  stroke="#096555"
                  strokeDasharray="2 1"
                  fill="none"
                />
              </svg>
              <span
                className="van"
                style={{
                  left: 8 + (active.x - 8) * progress + "%",
                  top: 79 + (active.y - 79) * progress + "%",
                }}
              >
                <Ambulance />
              </span>
            </>
          )}
        </div>
        <div className="simlabel">
          <i /> Simulated map
        </div>
        <button
          className="layer"
          aria-label="Toggle city detail"
          aria-pressed={zoom}
          onClick={() => scale(!zoom)}
        >
          <Layers size={19} />
        </button>
        <div className="map-nav">
          <span>0{i + 1} / 03</span>
          <button
            aria-label="Previous incident"
            onClick={() => set((i + 2) % 3)}
          >
            <ChevronLeft />
          </button>
          <button aria-label="Next incident" onClick={() => set((i + 1) % 3)}>
            <ChevronRight />
          </button>
        </div>
      </div>
    </MotionConfig>
  );
}
