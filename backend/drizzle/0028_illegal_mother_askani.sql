ALTER TABLE "estate"."listings" ALTER COLUMN "furnishing" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "estate"."listings" ALTER COLUMN "furnishing" DROP NOT NULL;--> statement-breakpoint
-- Nothing could ever set furnishing before this release, so every value in the
-- table is the old default rather than something a poster said.
UPDATE "estate"."listings" SET "furnishing" = NULL;
