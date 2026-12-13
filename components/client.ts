import { useQuery } from "@tanstack/react-query";
export async function request(
  path: string,
  body?: unknown,
  method = body === undefined ? "GET" : "POST",
  signal?: AbortSignal,
) {
  const binary = body instanceof Blob;
  const r = await fetch("/api/" + path, {
    method,
    signal,
    cache: "no-store",
    body: binary ? body : JSON.stringify(body),
    headers: binary
      ? { "Content-Type": body.type }
      : { "Content-Type": "application/json" },
  });
  if (!r.ok) {
    const data = await r.json().catch(() => null);
    throw Error(
      data?.error ?? "Request failed (" + r.status + "). Please retry.",
    );
  }
  return r;
}
export async function api<T>(...args: Parameters<typeof request>): Promise<T> {
  return (await request(...args)).json();
}
export function useData<T>(path: string, enabled = true) {
  return useQuery({
    queryKey: [path],
    queryFn: ({ signal }) => api<T>(path, undefined, "GET", signal),
    enabled,
    refetchInterval: 20000,
  });
}
