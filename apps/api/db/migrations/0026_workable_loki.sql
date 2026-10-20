ALTER TABLE "estate"."listing_media" ADD COLUMN "storage_key" text;--> statement-breakpoint
ALTER TABLE "estate"."listing_media" ADD COLUMN "content_type" text;--> statement-breakpoint
ALTER TABLE "estate"."listing_media" ADD COLUMN "size_bytes" integer;