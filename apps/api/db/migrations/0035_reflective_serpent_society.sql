ALTER TABLE "estate"."listings" ADD COLUMN "preferred_tenants" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "non_veg_allowed" boolean;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "pets_allowed" boolean;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "is_maintenance_included" boolean;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "water_supply" text;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "has_gated_security" boolean;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "lock_in_months" smallint;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "notice_months" smallint;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_preferred_tenants_check" CHECK ("estate"."listings"."preferred_tenants" <@ array['family', 'bachelor_men', 'bachelor_women', 'company']::text[]);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_water_supply_check" CHECK ("estate"."listings"."water_supply" in ('corporation', 'borewell', 'both'));--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_lock_in_check" CHECK ("estate"."listings"."lock_in_months" between 0 and 60);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_notice_check" CHECK ("estate"."listings"."notice_months" between 0 and 12);