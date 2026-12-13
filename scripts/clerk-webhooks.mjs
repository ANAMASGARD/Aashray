import { spawn } from "node:child_process";
import { createInterface } from "node:readline";

const token = process.env.CLERK_WEBHOOK_RELAY_TOKEN;
if (!token) throw new Error("Missing CLERK_WEBHOOK_RELAY_TOKEN");

const listener = spawn("npx", [
  "-y", "clerk@4.7.1", "webhooks", "listen", "--json",
  "--token", token,
  "--forward-to", "http://127.0.0.1:3000/api/webhooks/clerk",
], { stdio: ["ignore", "pipe", "inherit"] });

// Relay output includes the private inbox URL and full user payloads.
for await (const line of createInterface({ input: listener.stdout })) {
  const event = JSON.parse(line);
  console.log("Clerk relay:", event.type, event.status ?? "");
}
