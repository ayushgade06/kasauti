ALTER TABLE "panel_members" ADD COLUMN "mst_self_reported" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "panel_members" ADD COLUMN "source_url" text;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "source_url" text;