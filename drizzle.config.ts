import { loadEnvConfig } from "@next/env";
import { defineConfig } from "drizzle-kit";
import { z } from "zod";
import { databaseUrl } from "./db/connection";

loadEnvConfig(process.cwd());

const direct = process.argv.includes("generate")
  ? undefined
  : z
      .url({ protocol: /^postgres(ql)?$/ })
      .parse(process.env.DATABASE_URL_UNPOOLED);

export default defineConfig({
  dialect: "postgresql",
  schema: "./db/schema.ts",
  out: "./drizzle",
  ...(direct ? { dbCredentials: { url: databaseUrl(direct) } } : {}),
});
