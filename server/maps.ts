import { z } from "zod";
import { coordinate } from "@/lib/domain";
import { need, Fault } from "./config";
import { rows, json, type Actor } from "./store";
import { sql } from "drizzle-orm";
export async function mapRequest(a: Actor, kind: string, body: unknown) {
  const token = need("MAPBOX_SERVER_ACCESS_TOKEN");
  if (kind === "geocode") {
    if (process.env.MAPBOX_PERMANENT_GEOCODING !== "true")
      throw new Fault(
        503,
        "Enable MAPBOX_PERMANENT_GEOCODING for stored pins.",
      );
    const { address } = z
      .object({ address: z.string().trim().min(3).max(300) })
      .parse(body);
    const params = new URLSearchParams({
      q: address,
      access_token: token,
      permanent: "true",
      limit: "4",
    });
    const r = await fetch(
      "https://api.mapbox.com/search/geocode/v6/forward?" + params,
      { signal: AbortSignal.timeout(8000) },
    );
    if (!r.ok) throw new Fault(502, "Mapbox search unavailable.");
    return z
      .array(
        z.object({
          geometry: z.object({ coordinates: coordinate }),
          properties: z.object({
            full_address: z.string().optional(),
            name: z.string(),
          }),
        }),
      )
      .parse((await r.json()).features);
  }
  const { origin, destination, simulation } = z
    .object({
      origin: coordinate,
      destination: coordinate,
      simulation: z.uuid().optional(),
    })
    .parse(body);
  if (simulation && !a.admin) throw new Fault(403, "Administrator required.");
  const r = await fetch(
    `https://api.mapbox.com/directions/v5/mapbox/driving/${origin.join(",")};${destination.join(",")}?geometries=geojson&overview=full&access_token=${encodeURIComponent(token)}`,
    { signal: AbortSignal.timeout(8000) },
  );
  if (!r.ok) throw new Fault(502, "Mapbox directions unavailable.");
  const path = z
    .array(coordinate)
    .min(2)
    .safeParse((await r.json()).routes?.[0]?.geometry?.coordinates);
  if (!path.success) throw new Fault(422, "No driving route found.");
  if (simulation)
    await rows(
      sql`insert into rescue_simulations(incident_id,actor,origin) values(${simulation},${a.id},${json(origin)})`,
    );
  return path.data;
}
