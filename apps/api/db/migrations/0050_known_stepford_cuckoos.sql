ALTER TABLE "reveals"."contact_reveals" ALTER COLUMN "owner_status" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "reveals"."contact_reveals" ALTER COLUMN "owner_status" SET DEFAULT 'new'::text;--> statement-breakpoint
-- Lead statuses become New, Called, Visit planned, Closed. Both old end states close the lead.
UPDATE "reveals"."contact_reveals" SET "owner_status" = 'closed' WHERE "owner_status" IN ('visit_done', 'not_interested');--> statement-breakpoint
DROP TYPE "reveals"."lead_status";--> statement-breakpoint
CREATE TYPE "reveals"."lead_status" AS ENUM('new', 'called', 'visit_planned', 'closed');--> statement-breakpoint
ALTER TABLE "reveals"."contact_reveals" ALTER COLUMN "owner_status" SET DEFAULT 'new'::"reveals"."lead_status";--> statement-breakpoint
ALTER TABLE "reveals"."contact_reveals" ALTER COLUMN "owner_status" SET DATA TYPE "reveals"."lead_status" USING "owner_status"::"reveals"."lead_status";