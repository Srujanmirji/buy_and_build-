ALTER TABLE "estate"."listings" ADD COLUMN "bedroom_sizes" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "flooring" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "other_rooms" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "overlooking" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "price_includes" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "utilities_included" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "rent_offers" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "kitchen_type" text;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "current_condition" text;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "price_display" text;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "maintenance_period" text;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "parking_charges" text;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "painting_charges" text;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "covered_parking" smallint;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "open_parking" smallint;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "brokerage_bp" integer;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "membership_charge_paise" bigint;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "expected_rental_paise" bigint;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "is_under_loan" boolean;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "has_similar_units" boolean;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "is_deposit_negotiable" boolean;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "no_broker_responses" boolean;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_bedroom_sizes_check" CHECK (jsonb_typeof("estate"."listings"."bedroom_sizes") = 'array' and jsonb_array_length("estate"."listings"."bedroom_sizes") <= 20);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_flooring_check" CHECK ("estate"."listings"."flooring" <@ array['vitrified_tiles', 'ceramic_tiles', 'mosaic', 'marble', 'italian_marble', 'granite', 'wooden', 'cement', 'concrete', 'polished_concrete', 'other']::text[]);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_other_rooms_check" CHECK ("estate"."listings"."other_rooms" <@ array['pooja', 'study', 'servant', 'store']::text[]);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_overlooking_check" CHECK ("estate"."listings"."overlooking" <@ array['pool', 'park', 'club', 'main_road', 'other']::text[]);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_price_includes_check" CHECK ("estate"."listings"."price_includes" <@ array['plc', 'car_parking', 'club_membership']::text[]);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_utilities_included_check" CHECK ("estate"."listings"."utilities_included" <@ array['electricity', 'water']::text[]);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_rent_offers_check" CHECK ("estate"."listings"."rent_offers" <@ array['free_rental_agreement', 'free_police_verification', 'zero_brokerage', 'fifteen_days_rent_off', 'one_month_rent_off', 'one_month_deposit', 'deposit_10_percent_off', 'deposit_30_percent_off', 'free_deep_cleaning', 'free_painting']::text[]);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_kitchen_type_check" CHECK ("estate"."listings"."kitchen_type" in ('modular', 'semi_modular', 'regular'));--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_current_condition_check" CHECK ("estate"."listings"."current_condition" in ('vacant', 'rented', 'own_business', 'new'));--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_price_display_check" CHECK ("estate"."listings"."price_display" in ('fixed', 'negotiable', 'onwards', 'call_for_price'));--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_maintenance_period_check" CHECK ("estate"."listings"."maintenance_period" in ('monthly', 'quarterly', 'half_yearly', 'yearly', 'one_time'));--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_parking_charges_check" CHECK ("estate"."listings"."parking_charges" in ('included', 'separate'));--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_painting_charges_check" CHECK ("estate"."listings"."painting_charges" in ('none', 'as_per_cost', 'one_month', 'custom'));--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_covered_parking_check" CHECK ("estate"."listings"."covered_parking" between 0 and 50);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_open_parking_check" CHECK ("estate"."listings"."open_parking" between 0 and 50);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_brokerage_bp_check" CHECK ("estate"."listings"."brokerage_bp" between 0 and 1000);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_membership_charge_paise_check" CHECK ("estate"."listings"."membership_charge_paise" >= 0);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_expected_rental_paise_check" CHECK ("estate"."listings"."expected_rental_paise" >= 0);