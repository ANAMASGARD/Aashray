import { useSyncExternalStore } from "react";

const query = "(max-width: 767px)";
function subscribe(update: () => void) {
  const viewport = window.matchMedia(query);
  viewport.addEventListener("change", update);
  return () => viewport.removeEventListener("change", update);
}
export function useIsMobile() {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}
