ALTER TABLE "estate"."listings" DROP CONSTRAINT "listings_water_supply_check";--> statement-breakpoint
ALTER TABLE "estate"."listings" DROP CONSTRAINT "listings_occupancy_check";--> statement-breakpoint
ALTER TABLE "estate"."listings" DROP CONSTRAINT "listings_lock_in_check";--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "zone_type" text;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "location_hub" text;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "building_type" text;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "pantry" text;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "electricity_connection" text;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "sewage" text;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "food_charges" text;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "pg_managed_by" text;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "flatmate_room_type" text;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "located_near" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "construction_types" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "weekend_meals" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "pg_rent_includes" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "common_areas" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "allowed_in_house" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "pg_services" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "flatmate_room_features" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "ideal_for" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "current_business" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "seats_min" smallint;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "seats_max" smallint;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "cabins" smallint;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "meeting_rooms" smallint;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "passenger_lifts" smallint;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "service_lifts" smallint;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "staircases" smallint;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "private_washrooms" smallint;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "shared_washrooms" smallint;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "entrance_width_ft" smallint;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "ceiling_height_ft" smallint;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "floors_allowed" smallint;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "open_sides" smallint;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "road_width_ft" smallint;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "lease_duration_years" smallint;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "lease_years_remaining" smallint;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "pg_total_beds" smallint;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "pg_notice_days" smallint;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "pg_lock_in_days" smallint;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "plot_length_ft" integer;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "plot_breadth_ft" integer;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "expected_roi_bp" integer;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "rent_escalation_bp" integer;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "current_lease_rent_paise" bigint;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "food_charge_paise" bigint;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "move_in_charge_paise" bigint;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "electricity_charge_paise" bigint;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "will_modify_interiors" boolean;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "is_corner_property" boolean;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "is_main_road_facing" boolean;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "has_fire_noc" boolean;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "has_occupancy_certificate" boolean;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "is_pre_leased" boolean;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "is_dg_ups_included" boolean;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "is_manager_on_site" boolean;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_zone_type_check" CHECK ("estate"."listings"."zone_type" in ('industrial', 'commercial', 'residential', 'special_economic_zone', 'open_spaces', 'agricultural', 'transport_communication', 'public_utilities', 'other'));--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_location_hub_check" CHECK ("estate"."listings"."location_hub" in ('it_park', 'business_park', 'other'));--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_building_type_check" CHECK ("estate"."listings"."building_type" in ('independent_house', 'business_park', 'mall', 'standalone_building', 'independent_shop'));--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_pantry_check" CHECK ("estate"."listings"."pantry" in ('dry', 'wet', 'none'));--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_electricity_connection_check" CHECK ("estate"."listings"."electricity_connection" in ('board', 'solar', 'both', 'none'));--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_sewage_check" CHECK ("estate"."listings"."sewage" in ('open', 'underground', 'none'));--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_food_charges_check" CHECK ("estate"."listings"."food_charges" in ('included', 'per_meal', 'fixed_monthly'));--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_pg_managed_by_check" CHECK ("estate"."listings"."pg_managed_by" in ('landlord', 'caretaker', 'professional'));--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_flatmate_room_type_check" CHECK ("estate"."listings"."flatmate_room_type" in ('private_room', 'shared_room'));--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_located_near_check" CHECK ("estate"."listings"."located_near" <@ array['entrance', 'elevator', 'stairs']::text[]);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_construction_types_check" CHECK ("estate"."listings"."construction_types" <@ array['shed', 'rooms', 'washroom', 'other']::text[]);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_weekend_meals_check" CHECK ("estate"."listings"."weekend_meals" <@ array['breakfast', 'lunch', 'dinner']::text[]);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_pg_rent_includes_check" CHECK ("estate"."listings"."pg_rent_includes" <@ array['laundry', 'electricity', 'water', 'wifi', 'housekeeping', 'dth']::text[]);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_common_areas_check" CHECK ("estate"."listings"."common_areas" <@ array['living_room', 'kitchen', 'dining_hall', 'study_room', 'breakout_room']::text[]);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_allowed_in_house_check" CHECK ("estate"."listings"."allowed_in_house" <@ array['smoking', 'drinking', 'pets', 'visitors', 'party']::text[]);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_pg_services_check" CHECK ("estate"."listings"."pg_services" <@ array['laundry', 'room_cleaning', 'warden']::text[]);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_flatmate_room_features_check" CHECK ("estate"."listings"."flatmate_room_features" <@ array['attached_bathroom', 'ac', 'balcony']::text[]);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_ideal_for_check" CHECK (cardinality("estate"."listings"."ideal_for") <= 20);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_current_business_check" CHECK (cardinality("estate"."listings"."current_business") <= 20);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_seats_min_check" CHECK ("estate"."listings"."seats_min" between 0 and 10000);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_seats_max_check" CHECK ("estate"."listings"."seats_max" between 0 and 10000);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_cabins_check" CHECK ("estate"."listings"."cabins" between 0 and 500);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_meeting_rooms_check" CHECK ("estate"."listings"."meeting_rooms" between 0 and 500);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_passenger_lifts_check" CHECK ("estate"."listings"."passenger_lifts" between 0 and 50);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_service_lifts_check" CHECK ("estate"."listings"."service_lifts" between 0 and 50);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_staircases_check" CHECK ("estate"."listings"."staircases" between 0 and 50);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_private_washrooms_check" CHECK ("estate"."listings"."private_washrooms" between 0 and 100);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_shared_washrooms_check" CHECK ("estate"."listings"."shared_washrooms" between 0 and 100);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_entrance_width_ft_check" CHECK ("estate"."listings"."entrance_width_ft" between 1 and 500);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_ceiling_height_ft_check" CHECK ("estate"."listings"."ceiling_height_ft" between 1 and 200);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_floors_allowed_check" CHECK ("estate"."listings"."floors_allowed" between 0 and 200);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_open_sides_check" CHECK ("estate"."listings"."open_sides" between 1 and 4);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_road_width_ft_check" CHECK ("estate"."listings"."road_width_ft" between 1 and 1000);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_lease_duration_years_check" CHECK ("estate"."listings"."lease_duration_years" between 1 and 99);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_lease_years_remaining_check" CHECK ("estate"."listings"."lease_years_remaining" between 0 and 99);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_pg_total_beds_check" CHECK ("estate"."listings"."pg_total_beds" between 1 and 5000);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_pg_notice_days_check" CHECK ("estate"."listings"."pg_notice_days" between 0 and 365);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_pg_lock_in_days_check" CHECK ("estate"."listings"."pg_lock_in_days" between 0 and 730);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_plot_length_ft_check" CHECK ("estate"."listings"."plot_length_ft" between 1 and 100000);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_plot_breadth_ft_check" CHECK ("estate"."listings"."plot_breadth_ft" between 1 and 100000);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_expected_roi_bp_check" CHECK ("estate"."listings"."expected_roi_bp" between 0 and 2000);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_rent_escalation_bp_check" CHECK ("estate"."listings"."rent_escalation_bp" between 0 and 10000);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_current_lease_rent_paise_check" CHECK ("estate"."listings"."current_lease_rent_paise" >= 0);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_food_charge_paise_check" CHECK ("estate"."listings"."food_charge_paise" >= 0);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_move_in_charge_paise_check" CHECK ("estate"."listings"."move_in_charge_paise" >= 0);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_electricity_charge_paise_check" CHECK ("estate"."listings"."electricity_charge_paise" >= 0);--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_water_supply_check" CHECK ("estate"."listings"."water_supply" in ('corporation', 'borewell', 'both', 'none'));--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_occupancy_check" CHECK ("estate"."listings"."occupancy" in ('whole', 'sharing', 'flatmates'));--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_lock_in_check" CHECK ("estate"."listings"."lock_in_months" between 0 and 120);