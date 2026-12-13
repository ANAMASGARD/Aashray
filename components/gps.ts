import { toast } from "sonner";
import type { Point } from "@/lib/domain";

export function gps(success: (p: Point, accuracy: number) => void) {
  if (!navigator.geolocation)
    return toast.error("Location unavailable. Enter an address instead.");
  navigator.geolocation.getCurrentPosition(
    ({ coords: c }) => success([c.longitude, c.latitude], c.accuracy),
    () => toast.error("Could not access location. Enter a landmark instead."),
    { timeout: 10000, enableHighAccuracy: true },
  );
}
