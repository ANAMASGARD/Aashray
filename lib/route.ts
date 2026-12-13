import { along } from "@turf/along";
import { bearing } from "@turf/bearing";
import { length } from "@turf/length";
import type { Point } from "./domain";
export interface ResponderPosition {
  responderId: string;
  point: Point;
  heading: number;
  timestamp: string;
  accuracyMeters: number;
}
export function journey(points: Point[]) {
  const line = { type: "LineString" as const, coordinates: points },
    total = length({ type: "Feature", properties: {}, geometry: line });
  return (fraction: number) => {
    const d = total * Math.max(0, Math.min(fraction, 1));
    const point = along(line, d).geometry.coordinates as Point;
    const heading = bearing(
      along(line, Math.max(0, d - 0.003)),
      along(line, Math.min(total, d + 0.003)),
    );
    return { point, heading };
  };
}
