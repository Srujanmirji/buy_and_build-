ALTER TABLE "estate"."listings" ADD COLUMN "is_exclusive" boolean;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "share_with_agents" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "visit_availability" jsonb;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "shown_by" text;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "secondary_phone" text;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "legal_docs" jsonb;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "rera_approved" boolean;--> statement-breakpoint
ALTER TABLE "reveals"."contact_reveals" ADD COLUMN "secondary_phone" text;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_shown_by_check" CHECK ("estate"."listings"."shown_by" in ('owner', 'neighbour', 'friend_relative', 'security', 'tenant', 'other'));--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_secondary_phone_check" CHECK ("estate"."listings"."secondary_phone" ~ '^\+91[6-9][0-9]{9}$');--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_visit_availability_check" CHECK (jsonb_typeof("estate"."listings"."visit_availability") = 'object');--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_legal_docs_check" CHECK (jsonb_typeof("estate"."listings"."legal_docs") = 'object');