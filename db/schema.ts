import { pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: text("id").primaryKey(), // Clerk user ID
  email: text("email"),
  firstName: text("first_name"),
  lastName: text("last_name"),
  username: text("username"),
  imageUrl: text("image_url"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
});

// Keep only the ID after deletion so a delayed delivery cannot restore a profile.
export const deletedUsers = pgTable("deleted_clerk_users", {
  id: text("id").primaryKey(),
});

import {
  bigserial,
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  uuid,
  vector,
  unique,
  check,
  customType,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

const id = () => uuid().primaryKey().defaultRandom();
const time = () => timestamp({ withTimezone: true }).defaultNow().notNull();
const owner = () => text().references(() => users.id, { onDelete: "set null" });
const geo = customType<{ data: string }>({
  dataType: () => "geography(Point,4326)",
});
const embedding = () => vector({ dimensions: 768 });
const model = () => text().default("gemini-embedding-2").notNull();
export const roles = pgTable(
  "user_roles",
  {
    user_id: text()
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text().notNull().default("reporter"),
  },
  (t) => [check("valid_role", sql`${t.role} in ('reporter','admin')`)],
);
export const sessions = pgTable("agent_sessions", {
  id: text().primaryKey(),
  owner: text().references(() => users.id, { onDelete: "cascade" }),
  state: jsonb().notNull().default({}),
  updated_at: time(),
});
export const messages = pgTable(
  "conversation_messages",
  {
    id: bigserial({ mode: "number" }).primaryKey(),
    session: text()
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    event: jsonb().notNull(),
    event_key: text().notNull(),
    created_at: time(),
  },
  (t) => [unique().on(t.session, t.event_key)],
);
export const reports = pgTable(
  "reports",
  {
    id: id(),
    owner: owner(),
    source: text().notNull(),
    source_key: text().notNull().unique(),
    sender: text(),
    chat: text(),
    message: text(),
    text: text().notNull(),
    category: text().notNull(),
    location: jsonb().notNull(),
    occurred: time(),
    fingerprint: text().notNull(),
    provenance: jsonb().notNull().default({}),
    duplicate: boolean().notNull().default(false),
    created_at: time(),
  },
  (t) => [
    index().on(t.owner, t.created_at),
    index().on(t.source, t.sender),
    index().on(t.fingerprint),
    check("valid_source", sql`${t.source} in ('web','voice','telegram')`),
  ],
);
const report = () => uuid().references(() => reports.id);
export const evidence = pgTable(
  "report_evidence",
  {
    id: id(),
    owner: owner(),
    report_id: report(),
    path: text().notNull().unique(),
    mime: text().notNull(),
    hash: text().notNull(),
    bytes: integer().notNull(),
    created_at: time(),
  },
  (t) => [index().on(t.hash), index().on(t.report_id)],
);
export const analyses = pgTable(
  "report_analyses",
  {
    id: id(),
    report_id: report().notNull(),
    version: integer().notNull().default(1),
    stage: text().notNull(),
    output: jsonb().notNull(),
    model: text().notNull(),
    files: jsonb().notNull(),
    created_at: time(),
  },
  (t) => [unique().on(t.report_id, t.stage, t.version)],
);
export const incidents = pgTable(
  "incidents",
  {
    id: id(),
    title: text().notNull(),
    summary: text().notNull(),
    category: text().notNull(),
    urgency: text().notNull(),
    verification: text().default("Unverified").notNull(),
    status: text().default("Open").notNull(),
    point: geo(),
    assigned: owner(),
    merged_into: uuid(),
    occurred: time(),
    created_at: time(),
    updated_at: time(),
  },
  (t) => [
    index().using("gist", t.point),
    index().on(t.category, t.occurred),
    index().on(t.updated_at),
    index("summary_fts").using("gin", sql`to_tsvector('simple',${t.summary})`),
    check(
      "incident_status",
      sql`${t.status} in ('Open','Acknowledged','Assigned','Resolved','Merged')`,
    ),
  ],
);
const incident = () => uuid().references(() => incidents.id);
export const links = pgTable(
  "incident_reports",
  { report_id: report().primaryKey(), incident_id: incident().notNull() },
  (t) => [index().on(t.incident_id)],
);
export const relations = pgTable(
  "incident_relations",
  {
    incident_id: incident().notNull(),
    related: incident().notNull(),
    kind: text().notNull(),
  },
  (t) => [unique().on(t.incident_id, t.related, t.kind)],
);
export const vectors = pgTable(
  "incident_embeddings",
  {
    incident_id: incident().primaryKey(),
    model: model(),
    embedding: embedding().notNull(),
  },
  (t) => [
    index().using("hnsw", t.embedding.op("vector_cosine_ops")),
    check("incident_model", sql`${t.model}='gemini-embedding-2'`),
  ],
);
export const events = pgTable(
  "incident_events",
  {
    id: bigserial({ mode: "number" }).primaryKey(),
    incident_id: incident().notNull(),
    kind: text().notNull(),
    created_at: time(),
  },
  (t) => [index().on(t.incident_id, t.created_at)],
);
export const resources = pgTable(
  "resources",
  {
    id: id(),
    name: text().notNull(),
    kind: text().notNull(),
    categories: text().array().notNull(),
    url: text().notNull(),
    contact: text().notNull(),
    verified: boolean().notNull().default(false),
    availability: text().notNull().default("Unknown"),
    verified_at: timestamp({ withTimezone: true }),
    authority: text(),
    capacity: integer(),
    accessibility: text(),
    fresh_hours: integer().notNull().default(24),
    point: geo(),
    updated_at: time(),
  },
  (t) => [index().using("gist", t.point)],
);
export const documents = pgTable("knowledge_documents", {
  id: text().primaryKey(),
  url: text().unique().notNull(),
  published: timestamp({ withTimezone: true }),
  retrieved: time(),
});
export const chunks = pgTable(
  "knowledge_chunks",
  {
    id: text().primaryKey(),
    document: text()
      .references(() => documents.id)
      .notNull(),
    category: text().notNull(),
    body: text().notNull(),
    model: model(),
    embedding: embedding(),
  },
  (t) => [
    index().using("hnsw", t.embedding.op("vector_cosine_ops")),
    check("knowledge_model", sql`${t.model}='gemini-embedding-2'`),
  ],
);
export const notices = pgTable(
  "notifications",
  {
    id: bigserial({ mode: "number" }).primaryKey(),
    key: text().unique().notNull(),
    kind: text().notNull(),
    incident_id: incident(),
    report_id: report(),
    recipient: text().references(() => users.id, { onDelete: "cascade" }),
    created_at: time(),
  },
  (t) => [index().on(t.recipient, t.id)],
);
export const receipts = pgTable(
  "notification_receipts",
  {
    notification: bigint({ mode: "number" })
      .notNull()
      .references(() => notices.id, { onDelete: "cascade" }),
    owner: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    acknowledged: boolean().notNull().default(false),
  },
  (t) => [unique().on(t.notification, t.owner)],
);
export const outbox = pgTable(
  "outbox_events",
  {
    id: id(),
    key: text().notNull().unique(),
    topic: text().notNull(),
    report_id: report(),
    payload: jsonb().notNull().default({}),
    attempts: integer().notNull().default(0),
    due: time(),
    done: boolean().default(false).notNull(),
  },
  (t) => [index().on(t.done, t.due)],
);
export const deliveries = pgTable("notification_deliveries", {
  id: id(),
  job: uuid()
    .notNull()
    .references(() => outbox.id),
  ok: boolean().notNull(),
  created_at: time(),
});
export const updates = pgTable(
  "telegram_updates",
  {
    id: text().primaryKey(),
    chat: text().notNull(),
    message: text().notNull(),
    created_at: time(),
  },
  (t) => [unique().on(t.chat, t.message)],
);
export const runs = pgTable("workflow_runs", {
  report_id: report().primaryKey(),
  run: text(),
  stage: text().notNull().default("Queued"),
  error: text(),
  updated_at: time(),
});
export const audits = pgTable("audit_logs", {
  id: id(),
  actor: owner(),
  incident_id: incident(),
  action: text().notNull(),
  detail: jsonb().notNull(),
  created_at: time(),
});
export const simulations = pgTable("rescue_simulations", {
  id: id(),
  incident_id: incident().notNull(),
  actor: owner(),
  origin: jsonb().notNull(),
  created_at: time(),
});
export const limits = pgTable("rate_limits", {
  key: text().primaryKey(),
  count: integer().notNull(),
  created_at: time(),
});

export const claims = pgTable(
  "incident_claims",
  {
    id: id(),
    incident_id: incident().notNull(),
    report_id: report().notNull(),
    field: text().notNull(),
    value: text().notNull(),
    classification: text().notNull(),
    origin: jsonb().notNull(),
    evidence: jsonb().notNull(),
    analysis_id: uuid().references(() => analyses.id),
    created_at: time(),
  },
  (t) => [index().on(t.incident_id), index().on(t.report_id)],
);
export const reviews = pgTable(
  "claim_reviews",
  {
    id: id(),
    claim_id: uuid()
      .notNull()
      .references(() => claims.id),
    reviewer: owner(),
    status: text().notNull(),
    correction: text(),
    reason: text().notNull(),
    related: uuid().references(() => claims.id),
    created_at: time(),
  },
  (t) => [index().on(t.claim_id, t.created_at)],
);
export const fusion = pgTable(
  "fusion_checks",
  {
    report_id: report().primaryKey(),
    incident_id: incident().notNull(),
    inputs: jsonb().notNull(),
    decision: text().notNull(),
    reason: text().notNull(),
    created_at: time(),
  },
  (t) => [index().on(t.incident_id)],
);
export const questions = pgTable(
  "clarifications",
  {
    id: id(),
    report_id: report().notNull(),
    actor: owner(),
    question: text().notNull(),
    reply_message: text(),
    created_at: time(),
  },
  (t) => [index().on(t.report_id), index().on(t.reply_message)],
);
export const followups = pgTable(
  "report_followups",
  {
    report_id: report().primaryKey(),
    parent: report().notNull(),
    request: uuid().references(() => questions.id),
    created_at: time(),
  },
  (t) => [index().on(t.parent), index().on(t.request)],
);
export const shares = pgTable(
  "incident_shares",
  {
    id: id(),
    incident_id: incident().notNull(),
    owner: owner(),
    token_hash: text().unique().notNull(),
    version: integer().notNull(),
    recipient: text().notNull(),
    approved: jsonb().notNull(),
    packet: jsonb().notNull(),
    created_at: time(),
    expires_at: timestamp({ withTimezone: true }).notNull(),
    revoked_at: timestamp({ withTimezone: true }),
  },
  (t) => [index().on(t.incident_id, t.owner)],
);
export const handoffs = pgTable(
  "handoff_events",
  {
    id: id(),
    incident_id: incident().notNull(),
    actor: owner(),
    state: text().notNull(),
    reference: text().notNull(),
    created_at: time(),
  },
  (t) => [index().on(t.incident_id, t.created_at)],
);
