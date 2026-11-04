ALTER TYPE "estate"."property_type" ADD VALUE 'pg';--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "pg_for" text;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "pg_suitable_for" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "meals" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "gate_closes_at" time;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "guests_allowed" boolean;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "pg_name" text;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "pg_room_options" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_pg_for_check" CHECK ("estate"."listings"."pg_for" in ('men', 'women', 'anyone'));--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_pg_suitable_for_check" CHECK ("estate"."listings"."pg_suitable_for" <@ array['students', 'working']::text[]);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_meals_check" CHECK ("estate"."listings"."meals" <@ array['breakfast', 'lunch', 'dinner']::text[]);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_pg_name_check" CHECK (char_length("estate"."listings"."pg_name") <= 120);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_pg_room_options_check" CHECK (jsonb_typeof("estate"."listings"."pg_room_options") = 'array');--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_pg_shape_check" CHECK (case when "estate"."listings"."property_type"::text = 'pg'
        then "estate"."listings"."purpose" = 'rent' and "estate"."listings"."pg_for" is not null and jsonb_array_length("estate"."listings"."pg_room_options") between 1 and 6
        else "estate"."listings"."pg_for" is null and jsonb_array_length("estate"."listings"."pg_room_options") = 0 end);