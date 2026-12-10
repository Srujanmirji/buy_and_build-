ALTER TYPE "estate"."property_type" ADD VALUE 'independent_house';--> statement-breakpoint
ALTER TYPE "estate"."property_type" ADD VALUE 'duplex';--> statement-breakpoint
ALTER TYPE "estate"."property_type" ADD VALUE 'penthouse';--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "sub_locality" text;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "tower_name" text;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "directions" text;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "unit_no_private" text;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "transaction_type" text;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "rent_mode" text;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "occupancy" text;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "area_unit" text;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_transaction_type_check" CHECK ("estate"."listings"."transaction_type" in ('new', 'resale'));--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_rent_mode_check" CHECK ("estate"."listings"."rent_mode" in ('rent', 'lease'));--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_occupancy_check" CHECK ("estate"."listings"."occupancy" in ('whole', 'sharing'));--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_area_unit_check" CHECK ("estate"."listings"."area_unit" in ('sqft', 'sqyd', 'sqm', 'acre', 'hectare', 'cents', 'marla', 'bigha'));--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_sub_locality_check" CHECK (char_length("estate"."listings"."sub_locality") <= 160);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_tower_name_check" CHECK (char_length("estate"."listings"."tower_name") <= 80);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_directions_check" CHECK (char_length("estate"."listings"."directions") <= 500);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_unit_no_private_check" CHECK (char_length("estate"."listings"."unit_no_private") <= 40);