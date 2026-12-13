import { along } from "@turf/along";
import { bearing } from "@turf/bearing";
import { distance } from "@turf/distance";
import type { Point } from "./domain";

export interface ResponderPosition {
  responderId: string;
  point: Point;
  heading: number;
  timestamp: string;
  accuracyMeters: number;
}

// Index a road once. Each frame then searches for a single segment instead
// of measuring the entire route again for the vehicle and both heading points.
export function journey(points: Point[]) {
  if (!points.length) throw new RangeError("A route requires a position.");
  const cumulative = new Float64Array(points.length);
  for (let i = 1; i < points.length; i++) {
    cumulative[i] = cumulative[i - 1] + distance(points[i - 1], points[i]);
  }
  const last = points.length - 1;
  const total = cumulative[last];
  function position(km: number): Point {
    if (km <= 0) return points[0];
    if (km >= total) return points[last];
    let low = 0,
      high = last;
    while (high - low > 1) {
      const mid = Math.floor((low + high) / 2);
      if (cumulative[mid] <= km) low = mid;
      else high = mid;
    }
    return along(
      { type: "LineString", coordinates: [points[low], points[high]] },
      km - cumulative[low],
    ).geometry.coordinates as Point;
  }

  return (fraction: number) => {
    const km = total * Math.max(0, Math.min(fraction, 1));
    return {
      point: position(km),
      heading: total ? bearing(position(km - 0.003), position(km + 0.003)) : 0,
    };
  };
}
