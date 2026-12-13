CREATE EXTENSION IF NOT EXISTS postgis;
--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS vector;
--> statement-breakpoint
CREATE TABLE "report_analyses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"report_id" uuid NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"stage" text NOT NULL,
	"output" jsonb NOT NULL,
	"model" text NOT NULL,
	"files" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "report_analyses_report_id_stage_version_unique" UNIQUE("report_id","stage","version")
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor" text,
	"incident_id" uuid,
	"action" text NOT NULL,
	"detail" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "knowledge_chunks" (
	"id" text PRIMARY KEY NOT NULL,
	"document" text NOT NULL,
	"category" text NOT NULL,
	"body" text NOT NULL,
	"model" text DEFAULT 'gemini-embedding-2' NOT NULL,
	"embedding" vector(768),
	CONSTRAINT "knowledge_model" CHECK ("knowledge_chunks"."model"='gemini-embedding-2')
);
--> statement-breakpoint
CREATE TABLE "notification_deliveries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"job" uuid NOT NULL,
	"ok" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "knowledge_documents" (
	"id" text PRIMARY KEY NOT NULL,
	"url" text NOT NULL,
	"published" timestamp with time zone,
	"retrieved" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "knowledge_documents_url_unique" UNIQUE("url")
);
--> statement-breakpoint
CREATE TABLE "incident_events" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"incident_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "report_evidence" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner" text,
	"report_id" uuid,
	"path" text NOT NULL,
	"mime" text NOT NULL,
	"hash" text NOT NULL,
	"bytes" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "report_evidence_path_unique" UNIQUE("path")
);
--> statement-breakpoint
CREATE TABLE "incidents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" text NOT NULL,
	"summary" text NOT NULL,
	"category" text NOT NULL,
	"urgency" text NOT NULL,
	"verification" text DEFAULT 'Unverified' NOT NULL,
	"status" text DEFAULT 'Open' NOT NULL,
	"point" geography(Point,4326),
	"assigned" text,
	"merged_into" uuid,
	"occurred" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "incident_status" CHECK ("incidents"."status" in ('Open','Acknowledged','Assigned','Resolved','Merged'))
);
--> statement-breakpoint
CREATE TABLE "rate_limits" (
	"key" text PRIMARY KEY NOT NULL,
	"count" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "incident_reports" (
	"report_id" uuid PRIMARY KEY NOT NULL,
	"incident_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "conversation_messages" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"session" text NOT NULL,
	"event" jsonb NOT NULL,
	"event_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "conversation_messages_session_event_key_unique" UNIQUE("session","event_key")
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"kind" text NOT NULL,
	"incident_id" uuid,
	"report_id" uuid,
	"recipient" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "notifications_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "outbox_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text NOT NULL,
	"topic" text NOT NULL,
	"report_id" uuid,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"due" timestamp with time zone DEFAULT now() NOT NULL,
	"done" boolean DEFAULT false NOT NULL,
	CONSTRAINT "outbox_events_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "notification_receipts" (
	"notification" bigint NOT NULL,
	"owner" text NOT NULL,
	"acknowledged" boolean DEFAULT false NOT NULL,
	CONSTRAINT "notification_receipts_notification_owner_unique" UNIQUE("notification","owner")
);
--> statement-breakpoint
CREATE TABLE "incident_relations" (
	"incident_id" uuid NOT NULL,
	"related" uuid NOT NULL,
	"kind" text NOT NULL,
	CONSTRAINT "incident_relations_incident_id_related_kind_unique" UNIQUE("incident_id","related","kind")
);
--> statement-breakpoint
CREATE TABLE "reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner" text,
	"source" text NOT NULL,
	"source_key" text NOT NULL,
	"sender" text,
	"chat" text,
	"message" text,
	"text" text NOT NULL,
	"category" text NOT NULL,
	"location" jsonb NOT NULL,
	"occurred" timestamp with time zone DEFAULT now() NOT NULL,
	"fingerprint" text NOT NULL,
	"duplicate" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reports_source_key_unique" UNIQUE("source_key"),
	CONSTRAINT "valid_source" CHECK ("reports"."source" in ('web','voice','telegram'))
);
--> statement-breakpoint
CREATE TABLE "resources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"categories" text[] NOT NULL,
	"url" text NOT NULL,
	"contact" text NOT NULL,
	"verified" boolean DEFAULT false NOT NULL,
	"point" geography(Point,4326),
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_roles" (
	"user_id" text PRIMARY KEY NOT NULL,
	"role" text DEFAULT 'reporter' NOT NULL,
	CONSTRAINT "valid_role" CHECK ("user_roles"."role" in ('reporter','admin'))
);
--> statement-breakpoint
CREATE TABLE "workflow_runs" (
	"report_id" uuid PRIMARY KEY NOT NULL,
	"run" text,
	"stage" text DEFAULT 'Queued' NOT NULL,
	"error" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "agent_sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"owner" text,
	"state" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rescue_simulations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"incident_id" uuid NOT NULL,
	"actor" text,
	"origin" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "telegram_updates" (
	"id" text PRIMARY KEY NOT NULL,
	"chat" text NOT NULL,
	"message" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "telegram_updates_chat_message_unique" UNIQUE("chat","message")
);
--> statement-breakpoint
CREATE TABLE "incident_embeddings" (
	"incident_id" uuid PRIMARY KEY NOT NULL,
	"model" text DEFAULT 'gemini-embedding-2' NOT NULL,
	"embedding" vector(768) NOT NULL,
	CONSTRAINT "incident_model" CHECK ("incident_embeddings"."model"='gemini-embedding-2')
);
--> statement-breakpoint
ALTER TABLE "report_analyses" ADD CONSTRAINT "report_analyses_report_id_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."reports"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_users_id_fk" FOREIGN KEY ("actor") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_incident_id_incidents_id_fk" FOREIGN KEY ("incident_id") REFERENCES "public"."incidents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge_chunks" ADD CONSTRAINT "knowledge_chunks_document_knowledge_documents_id_fk" FOREIGN KEY ("document") REFERENCES "public"."knowledge_documents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_deliveries" ADD CONSTRAINT "notification_deliveries_job_outbox_events_id_fk" FOREIGN KEY ("job") REFERENCES "public"."outbox_events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "incident_events" ADD CONSTRAINT "incident_events_incident_id_incidents_id_fk" FOREIGN KEY ("incident_id") REFERENCES "public"."incidents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_evidence" ADD CONSTRAINT "report_evidence_owner_users_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_evidence" ADD CONSTRAINT "report_evidence_report_id_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."reports"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "incidents" ADD CONSTRAINT "incidents_assigned_users_id_fk" FOREIGN KEY ("assigned") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "incident_reports" ADD CONSTRAINT "incident_reports_report_id_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."reports"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "incident_reports" ADD CONSTRAINT "incident_reports_incident_id_incidents_id_fk" FOREIGN KEY ("incident_id") REFERENCES "public"."incidents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation_messages" ADD CONSTRAINT "conversation_messages_session_agent_sessions_id_fk" FOREIGN KEY ("session") REFERENCES "public"."agent_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_incident_id_incidents_id_fk" FOREIGN KEY ("incident_id") REFERENCES "public"."incidents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_report_id_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."reports"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_recipient_users_id_fk" FOREIGN KEY ("recipient") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outbox_events" ADD CONSTRAINT "outbox_events_report_id_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."reports"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_receipts" ADD CONSTRAINT "notification_receipts_notification_notifications_id_fk" FOREIGN KEY ("notification") REFERENCES "public"."notifications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_receipts" ADD CONSTRAINT "notification_receipts_owner_users_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "incident_relations" ADD CONSTRAINT "incident_relations_incident_id_incidents_id_fk" FOREIGN KEY ("incident_id") REFERENCES "public"."incidents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "incident_relations" ADD CONSTRAINT "incident_relations_related_incidents_id_fk" FOREIGN KEY ("related") REFERENCES "public"."incidents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_owner_users_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workflow_runs" ADD CONSTRAINT "workflow_runs_report_id_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."reports"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_sessions" ADD CONSTRAINT "agent_sessions_owner_users_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rescue_simulations" ADD CONSTRAINT "rescue_simulations_incident_id_incidents_id_fk" FOREIGN KEY ("incident_id") REFERENCES "public"."incidents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rescue_simulations" ADD CONSTRAINT "rescue_simulations_actor_users_id_fk" FOREIGN KEY ("actor") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "incident_embeddings" ADD CONSTRAINT "incident_embeddings_incident_id_incidents_id_fk" FOREIGN KEY ("incident_id") REFERENCES "public"."incidents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "knowledge_chunks_embedding_index" ON "knowledge_chunks" USING hnsw ("embedding" vector_cosine_ops);--> statement-breakpoint
CREATE INDEX "incident_events_incident_id_created_at_index" ON "incident_events" USING btree ("incident_id","created_at");--> statement-breakpoint
CREATE INDEX "report_evidence_hash_index" ON "report_evidence" USING btree ("hash");--> statement-breakpoint
CREATE INDEX "report_evidence_report_id_index" ON "report_evidence" USING btree ("report_id");--> statement-breakpoint
CREATE INDEX "incidents_point_index" ON "incidents" USING gist ("point");--> statement-breakpoint
CREATE INDEX "incidents_category_occurred_index" ON "incidents" USING btree ("category","occurred");--> statement-breakpoint
CREATE INDEX "incidents_updated_at_index" ON "incidents" USING btree ("updated_at");--> statement-breakpoint
CREATE INDEX "summary_fts" ON "incidents" USING gin (to_tsvector('simple',"summary"));--> statement-breakpoint
CREATE INDEX "incident_reports_incident_id_index" ON "incident_reports" USING btree ("incident_id");--> statement-breakpoint
CREATE INDEX "notifications_recipient_id_index" ON "notifications" USING btree ("recipient","id");--> statement-breakpoint
CREATE INDEX "outbox_events_done_due_index" ON "outbox_events" USING btree ("done","due");--> statement-breakpoint
CREATE INDEX "reports_owner_created_at_index" ON "reports" USING btree ("owner","created_at");--> statement-breakpoint
CREATE INDEX "reports_source_sender_index" ON "reports" USING btree ("source","sender");--> statement-breakpoint
CREATE INDEX "reports_fingerprint_index" ON "reports" USING btree ("fingerprint");--> statement-breakpoint
CREATE INDEX "resources_point_index" ON "resources" USING gist ("point");--> statement-breakpoint
CREATE INDEX "incident_embeddings_embedding_index" ON "incident_embeddings" USING hnsw ("embedding" vector_cosine_ops);
--> statement-breakpoint
ALTER TABLE incidents ADD FOREIGN KEY (merged_into) REFERENCES incidents(id);
--> statement-breakpoint
INSERT INTO resources(name,kind,categories,url,contact,verified) VALUES
('India Emergency Response Support System','National helpline',ARRAY['Unknown','Flood','Road accident','Fire','Medical emergency','Public safety','Food shortage','Infrastructure damage','Missing person'],'https://www.mha.gov.in/emergency-response-support-system-erss','112',true);
--> statement-breakpoint
INSERT INTO knowledge_documents(id,url,retrieved) VALUES
('erss','https://www.mha.gov.in/emergency-response-support-system-erss','2026-12-13'),
('nws','https://www.weather.gov/safety/flood-during','2026-12-13');
--> statement-breakpoint
INSERT INTO knowledge_chunks(id,document,category,body) VALUES
('india','erss','Unknown','For an emergency in India call 112 for police, fire or medical help. भारत में आपातकालीन सहायता के लिए 112 पर कॉल करें।'),
('water','nws','Flood','Avoid walking or driving through floodwater. Follow local evacuation instructions. बाढ़ के पानी में पैदल या वाहन से न जाएँ।');
