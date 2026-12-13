// Only the container runs this entry point. Vercel uses its managed Workflow backend.
import { createServer } from "node:http";
import { once } from "node:events";
import next from "next";

const port = Number(process.env.PORT || 8080);
const internalPort = port === 3001 ? 3002 : 3001;
const postgres =
  process.env.WORKFLOW_TARGET_WORLD === "@workflow/world-postgres";
if (
  !postgres ||
  !process.env.WORKFLOW_POSTGRES_URL ||
  !process.env.WORKFLOW_POSTGRES_ENCRYPTION_KEYS
) {
  throw new Error(
    "Configure Postgres World, its direct database URL and encryption keys before starting the worker.",
  );
}

process.env.WORKFLOW_LOCAL_BASE_URL = "http://127.0.0.1:" + internalPort;
const app = next({ dev: false, port });
await app.prepare();
const handle = app.getRequestHandler();

// Postgres World deliveries have no HTTP signature. Only the worker gets
// the loopback listener. This app has no public Workflow webhook or actions.
const internal = createServer(handle);
internal.listen(internalPort, "127.0.0.1");
await once(internal, "listening");
const { getWorld } = await import("workflow/runtime");
const world = await getWorld();
await world.start?.();

const ingress = createServer((req, res) => {
  const path = req.url.split("?")[0];
  const read = req.method === "GET" || req.method === "HEAD";
  const api = /^\/api\/[a-zA-Z0-9_/-]+$/.test(path);
  if (
    path.includes("\\") ||
    /(?:^|\/)\./.test(path) ||
    /%2[ef]|%5c|%25/i.test(path) ||
    (!read && !api && path !== "/packet")
  ) {
    res.writeHead(404).end();
    return;
  }
  return handle(req, res);
});
ingress.listen(port, "0.0.0.0");
await once(ingress, "listening");
console.log("Aashray ready on port", port);
