import { distance } from "@turf/distance";
import { z } from "zod";
import { coordinate, type Point, type Resource, type Incident } from "./domain";

export const needs = {
  hospital: {
    label: "Medical help",
    category: "Medical emergency",
    kind: "Hospital",
    model: "hospital",
  },
  police_station: {
    label: "Police assistance",
    category: "Public safety",
    kind: "Police",
    model: "police",
  },
  fire_station: {
    label: "Fire & rescue",
    category: "Fire",
    kind: "Fire station",
    model: "fire",
  },
  homeless_shelter: {
    label: "Find shelter",
    category: "Flood",
    kind: "Shelter",
    model: "shelter",
  },
} as const;
export type Need = keyof typeof needs;
export function needFor(category: Incident["category"]): Need | undefined {
  switch (category) {
    case "Flood":
    case "Earthquake":
      return "homeless_shelter";
    case "Medical emergency":
    case "Road accident":
      return "hospital";
    case "Fire":
      return "fire_station";
    case "Public safety":
    case "Missing person":
      return "police_station";
  }
}
export type Facility = {
  freshness?: string;
  id: string;
  name: string;
  point: Point;
  km: number;
  kind: string;
  model: string;
  url?: string;
  address?: string;
};

const listing = z.object({
  geometry: z.object({ coordinates: coordinate }),
  properties: z.object({
    name: z.string().min(1),
    mapbox_id: z.string(),
    poi_category_ids: z.string().array(),
    full_address: z.string().optional(),
  }),
});

// Search Box results are temporary. Never add them to the verified directory.
export function nearby(
  need: Need,
  point: Point,
  results: unknown[],
  directory: Resource[],
) {
  const places: Facility[] = [];
  const add = (place: Omit<Facility, "km">) => {
    const km = distance(point, place.point);
    if (
      km <= 50 &&
      !places.some(
        (p) =>
          p.id === place.id ||
          (p.name.toLowerCase() === place.name.toLowerCase() &&
            distance(p.point, place.point) < 0.15),
      )
    )
      places.push({ ...place, km });
  };
  for (const r of directory) {
    if (
      !r.verified ||
      !r.point ||
      !(
        r.kind === needs[need].kind ||
        (["Relief camp", "Rescue"].includes(r.kind) &&
          (r.categories.includes(needs[need].category) ||
            (need === "homeless_shelter" &&
              r.categories.includes("Earthquake"))))
      )
    )
      continue;
    add({
      id: r.id,
      name: r.name,
      point: r.point,
      kind: r.kind,
      url: r.url,
      freshness: r.freshness,
      model: needs[need].model,
    });
  }
  for (const raw of results) {
    const f = listing.safeParse(raw);
    if (!f.success) continue;
    const { properties: p, geometry } = f.data;
    if (!p.poi_category_ids.includes(need)) continue;
    // Mapbox also categorizes individual practitioners as hospital units.
    if (
      need === "hospital" &&
      p.poi_category_ids.includes("hospital_unit") &&
      !/hospital|medical (centre|center|college|institute)|अस्पताल|चिकित्सालय/i.test(
        p.name,
      )
    )
      continue;
    add({
      id: p.mapbox_id,
      name: p.name,
      point: geometry.coordinates,
      kind: needs[need].kind,
      address: p.full_address,
      model: needs[need].model,
    });
  }
  // Deduplicate first so a second Mapbox listing cannot reintroduce a
  // facility the directory currently marks as unavailable.
  return places
    .filter((place) => place.freshness !== "Confirmed unavailable")
    .sort((a, b) => a.km - b.km)
    .slice(0, 8);
}
