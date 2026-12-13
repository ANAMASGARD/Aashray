CREATE TABLE "incident_claims" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"incident_id" uuid NOT NULL,
	"report_id" uuid NOT NULL,
	"field" text NOT NULL,
	"value" text NOT NULL,
	"classification" text NOT NULL,
	"origin" jsonb NOT NULL,
	"evidence" jsonb NOT NULL,
	"analysis_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "report_followups" (
	"report_id" uuid PRIMARY KEY NOT NULL,
	"parent" uuid NOT NULL,
	"request" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fusion_checks" (
	"report_id" uuid PRIMARY KEY NOT NULL,
	"incident_id" uuid NOT NULL,
	"inputs" jsonb NOT NULL,
	"decision" text NOT NULL,
	"reason" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "handoff_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"incident_id" uuid NOT NULL,
	"actor" text,
	"state" text NOT NULL,
	"reference" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "clarifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"report_id" uuid NOT NULL,
	"actor" text,
	"question" text NOT NULL,
	"reply_message" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "claim_reviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"claim_id" uuid NOT NULL,
	"reviewer" text,
	"status" text NOT NULL,
	"correction" text,
	"reason" text NOT NULL,
	"related" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "incident_shares" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"incident_id" uuid NOT NULL,
	"owner" text,
	"token_hash" text NOT NULL,
	"version" integer NOT NULL,
	"recipient" text NOT NULL,
	"approved" jsonb NOT NULL,
	"packet" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "incident_shares_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
ALTER TABLE "reports" ADD COLUMN "provenance" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "resources" ADD COLUMN "availability" text DEFAULT 'Unknown' NOT NULL;--> statement-breakpoint
ALTER TABLE "resources" ADD COLUMN "verified_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "resources" ADD COLUMN "authority" text;--> statement-breakpoint
ALTER TABLE "resources" ADD COLUMN "capacity" integer;--> statement-breakpoint
ALTER TABLE "resources" ADD COLUMN "accessibility" text;--> statement-breakpoint
ALTER TABLE "resources" ADD COLUMN "fresh_hours" integer DEFAULT 24 NOT NULL;--> statement-breakpoint
ALTER TABLE "incident_claims" ADD CONSTRAINT "incident_claims_incident_id_incidents_id_fk" FOREIGN KEY ("incident_id") REFERENCES "public"."incidents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "incident_claims" ADD CONSTRAINT "incident_claims_report_id_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."reports"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "incident_claims" ADD CONSTRAINT "incident_claims_analysis_id_report_analyses_id_fk" FOREIGN KEY ("analysis_id") REFERENCES "public"."report_analyses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_followups" ADD CONSTRAINT "report_followups_report_id_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."reports"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_followups" ADD CONSTRAINT "report_followups_parent_reports_id_fk" FOREIGN KEY ("parent") REFERENCES "public"."reports"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_followups" ADD CONSTRAINT "report_followups_request_clarifications_id_fk" FOREIGN KEY ("request") REFERENCES "public"."clarifications"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fusion_checks" ADD CONSTRAINT "fusion_checks_report_id_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."reports"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fusion_checks" ADD CONSTRAINT "fusion_checks_incident_id_incidents_id_fk" FOREIGN KEY ("incident_id") REFERENCES "public"."incidents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "handoff_events" ADD CONSTRAINT "handoff_events_incident_id_incidents_id_fk" FOREIGN KEY ("incident_id") REFERENCES "public"."incidents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "handoff_events" ADD CONSTRAINT "handoff_events_actor_users_id_fk" FOREIGN KEY ("actor") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clarifications" ADD CONSTRAINT "clarifications_report_id_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."reports"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clarifications" ADD CONSTRAINT "clarifications_actor_users_id_fk" FOREIGN KEY ("actor") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "claim_reviews" ADD CONSTRAINT "claim_reviews_claim_id_incident_claims_id_fk" FOREIGN KEY ("claim_id") REFERENCES "public"."incident_claims"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "claim_reviews" ADD CONSTRAINT "claim_reviews_reviewer_users_id_fk" FOREIGN KEY ("reviewer") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "claim_reviews" ADD CONSTRAINT "claim_reviews_related_incident_claims_id_fk" FOREIGN KEY ("related") REFERENCES "public"."incident_claims"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "incident_shares" ADD CONSTRAINT "incident_shares_incident_id_incidents_id_fk" FOREIGN KEY ("incident_id") REFERENCES "public"."incidents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "incident_shares" ADD CONSTRAINT "incident_shares_owner_users_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "incident_claims_incident_id_index" ON "incident_claims" USING btree ("incident_id");--> statement-breakpoint
CREATE INDEX "incident_claims_report_id_index" ON "incident_claims" USING btree ("report_id");--> statement-breakpoint
CREATE INDEX "report_followups_parent_index" ON "report_followups" USING btree ("parent");--> statement-breakpoint
CREATE INDEX "report_followups_request_index" ON "report_followups" USING btree ("request");--> statement-breakpoint
CREATE INDEX "fusion_checks_incident_id_index" ON "fusion_checks" USING btree ("incident_id");--> statement-breakpoint
CREATE INDEX "handoff_events_incident_id_created_at_index" ON "handoff_events" USING btree ("incident_id","created_at");--> statement-breakpoint
CREATE INDEX "clarifications_report_id_index" ON "clarifications" USING btree ("report_id");--> statement-breakpoint
CREATE INDEX "clarifications_reply_message_index" ON "clarifications" USING btree ("reply_message");--> statement-breakpoint
CREATE INDEX "claim_reviews_claim_id_created_at_index" ON "claim_reviews" USING btree ("claim_id","created_at");--> statement-breakpoint
CREATE INDEX "incident_shares_incident_id_owner_index" ON "incident_shares" USING btree ("incident_id","owner");--> statement-breakpoint
-- Original linkage stays immutable. Current membership follows incident_reports after a split or merge.
CREATE FUNCTION aashray_capture(rid uuid, mode text, aid uuid DEFAULT NULL) RETURNS void LANGUAGE sql AS $$
 WITH origin AS (
 SELECT r.*,l.incident_id,coalesce((SELECT jsonb_agg(jsonb_build_object('id',e.id,'sha256',e.hash,'mime',e.mime)) FROM report_evidence e WHERE e.report_id=r.id),'[]'::jsonb) AS files
 FROM reports r JOIN incident_reports l ON l.report_id=r.id WHERE r.id=rid
 ), facts AS (
 SELECT f.field,f.value,f.kind,null::uuid AS analysis_id,null::text AS model,null::integer AS version
 FROM origin r CROSS JOIN LATERAL (VALUES
 ('Original statement',r.text,'Reporter claim'),('Submitted category',r.category,'Reporter claim'),
 ('Location',r.location::text,CASE WHEN r.location ? 'point' THEN 'Reported location' ELSE 'Unknown' END),
 ('Time',r.occurred::text,CASE WHEN r.provenance->>'observed'='true' THEN 'Reporter claim' ELSE 'Receipt time proxy' END),
 ('Attachments',nullif(r.files,'[]'::jsonb)::text,'Source evidence')
 ) AS f(field,value,kind)
 WHERE mode='initial' OR (mode='pin' AND f.field='Location')
 UNION ALL
 SELECT k.field,v.value,CASE
 WHEN a.stage LIKE 'audio:%' THEN 'Speech transcript'
 WHEN k.field IN ('reporterClaims','reportedPeopleAffected','reportedTime','reportedLocation') THEN 'Extracted claim'
 WHEN k.field='observedFacts' THEN 'AI observation'
 WHEN k.field='contradictions' THEN 'Contradiction'
 WHEN k.field IN ('missingInformation','uncertaintyReasons') OR v.value IS NULL THEN 'Unknown'
 ELSE 'AI interpretation' END,a.id,a.model,a.version
 FROM report_analyses a CROSS JOIN LATERAL jsonb_each(a.output) k(field,data)
 CROSS JOIN LATERAL jsonb_array_elements_text(CASE WHEN jsonb_typeof(k.data)='array' THEN k.data ELSE jsonb_build_array(k.data) END) v(value)
 WHERE a.report_id=rid AND ((mode='initial') OR (mode='analysis' AND a.id=aid))
 AND (a.stage!='triage' OR k.field IN ('urgency','aiInferences','category','uncertaintyReasons','requiresImmediateAttention','guidanceIds'))
 AND k.field NOT IN ('candidateId','verificationStatus')
 )
 INSERT INTO incident_claims(incident_id,report_id,field,value,classification,origin,evidence,analysis_id)
 SELECT r.incident_id,r.id,f.field,coalesce(f.value,'Unknown'),f.kind,
 jsonb_build_object('channel',r.source,'submitted',r.created_at,'observed',CASE WHEN r.provenance->>'observed'='true' THEN r.occurred END,'location',r.location,'message',r.message,'metadata',r.provenance,'model',f.model,'version',f.version),
 r.files,f.analysis_id FROM origin r CROSS JOIN facts f WHERE f.value IS DISTINCT FROM '' AND (f.value IS NOT NULL OR f.analysis_id IS NOT NULL);
$$;
--> statement-breakpoint
CREATE FUNCTION aashray_capture_event() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_TABLE_NAME='incident_reports' THEN PERFORM aashray_capture(NEW.report_id,'initial');
 ELSIF TG_TABLE_NAME='reports' THEN PERFORM aashray_capture(NEW.id,'pin');
 ELSE PERFORM aashray_capture(NEW.report_id,'analysis',NEW.id);
 END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER capture_original AFTER INSERT ON incident_reports FOR EACH ROW EXECUTE FUNCTION aashray_capture_event();
--> statement-breakpoint
CREATE TRIGGER capture_analysis AFTER INSERT ON report_analyses FOR EACH ROW EXECUTE FUNCTION aashray_capture_event();
--> statement-breakpoint
CREATE TRIGGER capture_pin AFTER UPDATE OF location ON reports FOR EACH ROW WHEN (OLD.location IS DISTINCT FROM NEW.location) EXECUTE FUNCTION aashray_capture_event();
--> statement-breakpoint
SELECT aashray_capture(report_id,'initial') FROM incident_reports;

