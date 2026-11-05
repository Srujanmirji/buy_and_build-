ALTER TABLE "estate"."listings" ADD COLUMN "super_built_up_area_sqft" integer;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "property_subtype" text;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "located_in" text;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "is_all_inclusive_price" boolean;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "is_tax_excluded" boolean;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "booking_amount_paise" bigint;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "annual_dues_paise" bigint;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_super_built_up_area_sqft_check" CHECK ("estate"."listings"."super_built_up_area_sqft" > 0);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_booking_amount_paise_check" CHECK ("estate"."listings"."booking_amount_paise" >= 0);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_annual_dues_paise_check" CHECK ("estate"."listings"."annual_dues_paise" >= 0);