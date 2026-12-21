CREATE TYPE "public"."assay_status" AS ENUM('tuning', 'repairing', 'fanning_out', 'checking', 'done', 'aborted');--> statement-breakpoint
CREATE TYPE "public"."label" AS ENUM('faithful', 'minor', 'unfaithful');--> statement-breakpoint
CREATE TYPE "public"."product_status" AS ENUM('draft', 'ready', 'assaying', 'certified', 'not_ready', 'unsupported');--> statement-breakpoint
CREATE TYPE "public"."render_kind" AS ENUM('tune', 'repair', 'assay', 'shopper', 'spike');--> statement-breakpoint
CREATE TYPE "public"."render_status" AS ENUM('queued', 'starting', 'pending', 'success', 'failed', 'error');--> statement-breakpoint
CREATE TYPE "public"."subject_type" AS ENUM('panel', 'shopper');--> statement-breakpoint
CREATE TYPE "public"."verdict" AS ENUM('khara', 'caution', 'not_faithful', 'unchecked');--> statement-breakpoint
CREATE TABLE "assays" (
	"id" text PRIMARY KEY NOT NULL,
	"product_id" text NOT NULL,
	"status" "assay_status" DEFAULT 'tuning' NOT NULL,
	"title_variants" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"title_used" text,
	"panel_ids" text[] NOT NULL,
	"summary" jsonb,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"is_replay_pick" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "blobs" (
	"id" text PRIMARY KEY NOT NULL,
	"content_type" text NOT NULL,
	"bytes" "bytea" NOT NULL,
	"sha256" text NOT NULL,
	"is_public" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "checks" (
	"render_id" text PRIMARY KEY NOT NULL,
	"cv" jsonb NOT NULL,
	"vlm" jsonb,
	"vlm_note" text,
	"streaks" jsonb NOT NULL,
	"verdict" "verdict" NOT NULL,
	"thresholds_version" text NOT NULL,
	"model" text,
	"vlm_ms" integer,
	"vlm_input_tokens" integer,
	"vlm_output_tokens" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "judge_codes" (
	"id" text PRIMARY KEY NOT NULL,
	"code_hash" text NOT NULL,
	"label" text NOT NULL,
	"quota" integer DEFAULT 12 NOT NULL,
	"used" integer DEFAULT 0 NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "judge_codes_code_hash_unique" UNIQUE("code_hash")
);
--> statement-breakpoint
CREATE TABLE "labels" (
	"render_id" text PRIMARY KEY NOT NULL,
	"label" "label" NOT NULL,
	"streak_flags" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"labeled_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "llm_spend" (
	"id" text PRIMARY KEY NOT NULL,
	"render_id" text,
	"model" text NOT NULL,
	"input_tokens" integer NOT NULL,
	"output_tokens" integer NOT NULL,
	"cost_usd" numeric(8, 5) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "panel_members" (
	"id" text PRIMARY KEY NOT NULL,
	"alias" text NOT NULL,
	"photo_url" text NOT NULL,
	"mst" smallint NOT NULL,
	"body_descriptor" text NOT NULL,
	"consent_ref" text NOT NULL,
	"consent_signed_at" date NOT NULL,
	"is_reference" boolean DEFAULT false NOT NULL,
	"is_judge_sample" boolean DEFAULT false NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"baseline" jsonb,
	"clothsy_image_id" text,
	"clothsy_image_expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "products" (
	"id" text PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"brand_title" text NOT NULL,
	"occasion_tags" text[] DEFAULT '{}' NOT NULL,
	"price_inr" integer,
	"image_url" text NOT NULL,
	"image_w" integer NOT NULL,
	"image_h" integer NOT NULL,
	"card" jsonb,
	"card_confirmed" boolean DEFAULT false NOT NULL,
	"palette" jsonb,
	"tuned_title" text,
	"status" "product_status" DEFAULT 'draft' NOT NULL,
	"readiness" jsonb,
	"store_enabled" boolean DEFAULT false NOT NULL,
	"clothsy_image_id" text,
	"clothsy_image_expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "products_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "rate_events" (
	"id" text PRIMARY KEY NOT NULL,
	"session_id" text NOT NULL,
	"kind" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "renders" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" "render_kind" NOT NULL,
	"assay_id" text,
	"product_id" text NOT NULL,
	"subject_type" "subject_type" NOT NULL,
	"panel_member_id" text,
	"session_id" text,
	"title_used" text NOT NULL,
	"idempotency_key" text NOT NULL,
	"clothsy_tryon_id" text,
	"status" "render_status" DEFAULT 'queued' NOT NULL,
	"error_code" text,
	"error_message" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	"accepted_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"persisted_at" timestamp with time zone,
	"last_polled_at" timestamp with time zone,
	"poll_count" integer DEFAULT 0 NOT NULL,
	"attempt" integer DEFAULT 0 NOT NULL,
	"result_url" text,
	"result_content_type" text,
	"result_sha256" text,
	"has_ai_label" boolean,
	CONSTRAINT "renders_idempotency_key_unique" UNIQUE("idempotency_key")
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"adult_attested_at" timestamp with time zone,
	"consented_at" timestamp with time zone,
	"judge_code_id" text,
	"clothsy_person_image_id" text,
	"clothsy_person_image_expires_at" timestamp with time zone,
	"baseline" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "assays" ADD CONSTRAINT "assays_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "checks" ADD CONSTRAINT "checks_render_id_renders_id_fk" FOREIGN KEY ("render_id") REFERENCES "public"."renders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "labels" ADD CONSTRAINT "labels_render_id_renders_id_fk" FOREIGN KEY ("render_id") REFERENCES "public"."renders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "renders" ADD CONSTRAINT "renders_assay_id_assays_id_fk" FOREIGN KEY ("assay_id") REFERENCES "public"."assays"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "renders" ADD CONSTRAINT "renders_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "renders" ADD CONSTRAINT "renders_panel_member_id_panel_members_id_fk" FOREIGN KEY ("panel_member_id") REFERENCES "public"."panel_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "renders" ADD CONSTRAINT "renders_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_judge_code_id_judge_codes_id_fk" FOREIGN KEY ("judge_code_id") REFERENCES "public"."judge_codes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "assays_product_idx" ON "assays" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "rate_events_idx" ON "rate_events" USING btree ("session_id","kind","created_at");--> statement-breakpoint
CREATE INDEX "renders_status_idx" ON "renders" USING btree ("status");--> statement-breakpoint
CREATE INDEX "renders_started_idx" ON "renders" USING btree ("started_at");--> statement-breakpoint
CREATE INDEX "renders_assay_idx" ON "renders" USING btree ("assay_id");--> statement-breakpoint
CREATE INDEX "renders_product_kind_idx" ON "renders" USING btree ("product_id","kind");--> statement-breakpoint
CREATE INDEX "renders_session_idx" ON "renders" USING btree ("session_id");