// Neon issues sslmode=require URLs. Preserve pg's current certificate and
// hostname verification explicitly, including after a driver upgrade.
export function databaseUrl(value: string) {
  const url = new URL(value);
  if (url.hostname.endsWith(".neon.tech")) {
    url.searchParams.set("sslmode", "verify-full");
    return url.href;
  }
  return value;
}
