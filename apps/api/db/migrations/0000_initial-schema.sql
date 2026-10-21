CREATE SCHEMA "estate";
--> statement-breakpoint
CREATE SCHEMA "geo";
--> statement-breakpoint
CREATE SCHEMA "identity";
--> statement-breakpoint
CREATE SCHEMA "referral";
--> statement-breakpoint
CREATE SCHEMA "trades";
--> statement-breakpoint
CREATE TYPE "estate"."furnishing" AS ENUM('unfurnished', 'semi_furnished', 'fully_furnished');--> statement-breakpoint
CREATE TYPE "estate"."listing_purpose" AS ENUM('sale', 'rent');--> statement-breakpoint
CREATE TYPE "estate"."listing_status" AS ENUM('draft', 'pending_review', 'under_review', 'published', 'changes_required', 'paused', 'unavailable', 'rejected', 'expired', 'archived');--> statement-breakpoint
CREATE TYPE "estate"."owner_relationship" AS ENUM('owner', 'authorized_agent', 'exclusive_agent', 'developer_rep');--> statement-breakpoint
CREATE TYPE "estate"."property_type" AS ENUM('apartment', 'villa', 'plot', 'commercial_office', 'commercial_shop', 'warehouse', 'industrial', 'agricultural');--> statement-breakpoint
CREATE TYPE "identity"."agent_type" AS ENUM('independent_agent', 'agency_owner', 'agency_team_member', 'property_consultant', 'developer_representative', 'builder_representative');--> statement-breakpoint
CREATE TYPE "identity"."application_status" AS ENUM('not_started', 'draft', 'submitted', 'identity_review', 'professional_review', 'more_info_required', 'approved', 'rejected', 'temporarily_suspended', 'reverification_required');--> statement-breakpoint
CREATE TYPE "identity"."buyer_role" AS ENUM('home_builder', 'contractor_pro', 'property_investor', 'service_seeker');--> statement-breakpoint
CREATE TYPE "identity"."delivery_speed" AS ENUM('standard', 'express', 'scheduled');--> statement-breakpoint
CREATE TYPE "identity"."user_role" AS ENUM('buyer', 'agent', 'admin');--> statement-breakpoint
CREATE TYPE "referral"."ledger_entry_type" AS ENUM('earn', 'reversal', 'withdrawal');--> statement-breakpoint
CREATE TYPE "referral"."listing_kind" AS ENUM('property', 'service');--> statement-breakpoint
CREATE TYPE "referral"."withdrawal_status" AS ENUM('requested', 'paid', 'rejected');--> statement-breakpoint
CREATE TYPE "trades"."listing_status" AS ENUM('draft', 'pending_review', 'under_review', 'published', 'changes_required', 'paused', 'unavailable', 'rejected', 'expired', 'archived');--> statement-breakpoint
CREATE TYPE "trades"."service_category" AS ENUM('architects', 'plumbers', 'electricians', 'contractors');--> statement-breakpoint
CREATE TABLE "estate"."listing_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"listing_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"storage_key" text NOT NULL,
	"file_name" text NOT NULL,
	"uploaded_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "listing_documents_kind_check" CHECK ("estate"."listing_documents"."kind" in ('ownership_proof', 'agent_authorization'))
);
--> statement-breakpoint
CREATE TABLE "estate"."listing_media" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"listing_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"url" text NOT NULL,
	"caption" text,
	"is_cover" boolean DEFAULT false NOT NULL,
	"sort_order" smallint DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "listing_media_kind_check" CHECK ("estate"."listing_media"."kind" in ('photo', 'floor_plan', 'video'))
);
--> statement-breakpoint
CREATE TABLE "estate"."listings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"listing_code" text NOT NULL,
	"posted_by_user_id" uuid NOT NULL,
	"purpose" "estate"."listing_purpose" NOT NULL,
	"status" "estate"."listing_status" DEFAULT 'draft' NOT NULL,
	"title" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"project_name" text,
	"exact_address_private" text,
	"locality_public" text NOT NULL,
	"city" text NOT NULL,
	"state" text NOT NULL,
	"pincode" text,
	"landmark" text,
	"latitude" double precision,
	"longitude" double precision,
	"property_type" "estate"."property_type" NOT NULL,
	"bedrooms" smallint,
	"bathrooms" smallint,
	"balconies" smallint,
	"built_up_area_sqft" integer,
	"carpet_area_sqft" integer,
	"plot_area_sqft" integer,
	"furnishing" "estate"."furnishing" DEFAULT 'unfurnished' NOT NULL,
	"property_age_years" smallint,
	"total_floors" smallint,
	"property_floor" smallint,
	"facing" text,
	"parking" text,
	"amenities" text[] DEFAULT '{}'::text[] NOT NULL,
	"sale_price_paise" bigint,
	"monthly_rent_paise" bigint,
	"maintenance_paise" bigint,
	"security_deposit_paise" bigint,
	"is_price_negotiable" boolean DEFAULT false NOT NULL,
	"available_from" date,
	"relationship" "estate"."owner_relationship" NOT NULL,
	"is_verified" boolean DEFAULT false NOT NULL,
	"referral_code" text,
	"reviewer_feedback" text,
	"reviewed_by" uuid,
	"reviewed_at" timestamp with time zone,
	"published_at" timestamp with time zone,
	"view_count" integer DEFAULT 0 NOT NULL,
	"enquiry_count" integer DEFAULT 0 NOT NULL,
	"phone_reveal_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "listings_listing_code_unique" UNIQUE("listing_code"),
	CONSTRAINT "listings_latitude_check" CHECK ("estate"."listings"."latitude" between -90 and 90),
	CONSTRAINT "listings_longitude_check" CHECK ("estate"."listings"."longitude" between -180 and 180),
	CONSTRAINT "listings_bedrooms_check" CHECK ("estate"."listings"."bedrooms" >= 0),
	CONSTRAINT "listings_bathrooms_check" CHECK ("estate"."listings"."bathrooms" >= 0),
	CONSTRAINT "listings_balconies_check" CHECK ("estate"."listings"."balconies" >= 0),
	CONSTRAINT "listings_built_up_area_sqft_check" CHECK ("estate"."listings"."built_up_area_sqft" > 0),
	CONSTRAINT "listings_carpet_area_sqft_check" CHECK ("estate"."listings"."carpet_area_sqft" > 0),
	CONSTRAINT "listings_plot_area_sqft_check" CHECK ("estate"."listings"."plot_area_sqft" > 0),
	CONSTRAINT "listings_property_age_years_check" CHECK ("estate"."listings"."property_age_years" >= 0),
	CONSTRAINT "listings_sale_price_paise_check" CHECK ("estate"."listings"."sale_price_paise" >= 0),
	CONSTRAINT "listings_monthly_rent_paise_check" CHECK ("estate"."listings"."monthly_rent_paise" >= 0),
	CONSTRAINT "listings_maintenance_paise_check" CHECK ("estate"."listings"."maintenance_paise" >= 0),
	CONSTRAINT "listings_security_deposit_paise_check" CHECK ("estate"."listings"."security_deposit_paise" >= 0),
	CONSTRAINT "listing_has_a_price" CHECK ("estate"."listings"."status" = 'draft'
        or ("estate"."listings"."purpose" = 'sale' and "estate"."listings"."sale_price_paise" is not null)
        or ("estate"."listings"."purpose" = 'rent' and "estate"."listings"."monthly_rent_paise" is not null))
);
--> statement-breakpoint
CREATE TABLE "geo"."delivery_rates" (
	"pincode" text PRIMARY KEY NOT NULL,
	"base_fee_paise" bigint NOT NULL,
	"free_above_paise" bigint,
	"is_serviceable" boolean DEFAULT true NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "delivery_rates_base_fee_paise_check" CHECK ("geo"."delivery_rates"."base_fee_paise" >= 0),
	CONSTRAINT "delivery_rates_free_above_paise_check" CHECK ("geo"."delivery_rates"."free_above_paise" >= 0)
);
--> statement-breakpoint
CREATE TABLE "geo"."pincodes" (
	"pincode" text PRIMARY KEY NOT NULL,
	"district" text NOT NULL,
	"state" text NOT NULL,
	"latitude" double precision,
	"longitude" double precision,
	"is_deliverable" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pincodes_pincode_check" CHECK ("geo"."pincodes"."pincode" ~ '^[1-9][0-9]{5}$'),
	CONSTRAINT "pincodes_latitude_check" CHECK ("geo"."pincodes"."latitude" between -90 and 90),
	CONSTRAINT "pincodes_longitude_check" CHECK ("geo"."pincodes"."longitude" between -180 and 180)
);
--> statement-breakpoint
CREATE TABLE "geo"."post_offices_raw" (
	"circlename" text,
	"regionname" text,
	"divisionname" text,
	"officename" text,
	"pincode" text,
	"officetype" text,
	"delivery" text,
	"district" text,
	"statename" text,
	"latitude" text,
	"longitude" text
);
--> statement-breakpoint
CREATE TABLE "identity"."agent_applications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"reference_number" text NOT NULL,
	"agent_type" "identity"."agent_type" NOT NULL,
	"status" "identity"."application_status" DEFAULT 'draft' NOT NULL,
	"aadhaar_last4" text,
	"pan_number" text,
	"primary_city" text,
	"wizard_data" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"reviewer_feedback" text,
	"reviewed_by" uuid,
	"submitted_at" timestamp with time zone,
	"reviewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "agent_applications_user_id_unique" UNIQUE("user_id"),
	CONSTRAINT "agent_applications_reference_number_unique" UNIQUE("reference_number"),
	CONSTRAINT "agent_applications_aadhaar_last4_check" CHECK ("identity"."agent_applications"."aadhaar_last4" ~ '^[0-9]{4}$'),
	CONSTRAINT "agent_applications_pan_number_check" CHECK ("identity"."agent_applications"."pan_number" ~ '^[A-Z]{5}[0-9]{4}[A-Z]$')
);
--> statement-breakpoint
CREATE TABLE "identity"."otp_challenges" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"phone" text NOT NULL,
	"code_hash" "bytea" NOT NULL,
	"attempts" smallint DEFAULT 0 NOT NULL,
	"consumed_at" timestamp with time zone,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "identity"."sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" "bytea" NOT NULL,
	"user_agent" text,
	"ip_address" "inet",
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sessions_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "identity"."users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"phone" text NOT NULL,
	"phone_verified_at" timestamp with time zone,
	"email" text,
	"email_verified_at" timestamp with time zone,
	"password_hash" text,
	"role" "identity"."user_role" DEFAULT 'buyer' NOT NULL,
	"full_name" text,
	"buyer_role" "identity"."buyer_role",
	"city" text,
	"pincode" text,
	"delivery_speed" "identity"."delivery_speed" DEFAULT 'standard' NOT NULL,
	"interested_categories" text[] DEFAULT '{}'::text[] NOT NULL,
	"gstin" text,
	"whatsapp_notifications" boolean DEFAULT true NOT NULL,
	"is_onboarded" boolean DEFAULT false NOT NULL,
	"disabled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_phone_unique" UNIQUE("phone"),
	CONSTRAINT "users_email_unique" UNIQUE("email"),
	CONSTRAINT "users_phone_check" CHECK ("identity"."users"."phone" ~ '^\+[1-9][0-9]{7,14}$'),
	CONSTRAINT "users_email_check" CHECK ("identity"."users"."email" = lower("identity"."users"."email")),
	CONSTRAINT "users_pincode_check" CHECK ("identity"."users"."pincode" ~ '^[1-9][0-9]{5}$'),
	CONSTRAINT "users_gstin_check" CHECK ("identity"."users"."gstin" ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$')
);
--> statement-breakpoint
CREATE TABLE "referral"."agents" (
	"code" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"agent_name" text NOT NULL,
	"is_approved" boolean DEFAULT false NOT NULL,
	"is_removed" boolean DEFAULT false NOT NULL,
	"is_redemption_blocked" boolean DEFAULT false NOT NULL,
	"payout_account_name" text,
	"payout_account_number" text,
	"payout_ifsc" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "agents_user_id_unique" UNIQUE("user_id"),
	CONSTRAINT "agents_code_check" CHECK ("referral"."agents"."code" ~ '^[A-Z0-9]{4,16}$'),
	CONSTRAINT "agents_payout_ifsc_check" CHECK ("referral"."agents"."payout_ifsc" ~ '^[A-Z]{4}0[A-Z0-9]{6}$')
);
--> statement-breakpoint
CREATE TABLE "referral"."ledger_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"agent_code" text NOT NULL,
	"entry_type" "referral"."ledger_entry_type" NOT NULL,
	"points" integer NOT NULL,
	"listing_id" uuid,
	"listing_kind" "referral"."listing_kind",
	"referred_user_id" uuid,
	"withdrawal_id" uuid,
	"reverses_entry_id" uuid,
	"note" text NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ledger_entries_points_check" CHECK ("referral"."ledger_entries"."points" <> 0),
	CONSTRAINT "earn_is_positive" CHECK ("referral"."ledger_entries"."entry_type" <> 'earn' or "referral"."ledger_entries"."points" > 0),
	CONSTRAINT "reversal_is_negative" CHECK ("referral"."ledger_entries"."entry_type" <> 'reversal' or "referral"."ledger_entries"."points" < 0),
	CONSTRAINT "withdrawal_is_negative" CHECK ("referral"."ledger_entries"."entry_type" <> 'withdrawal' or "referral"."ledger_entries"."points" < 0),
	CONSTRAINT "award_names_its_listing" CHECK ("referral"."ledger_entries"."entry_type" <> 'earn'
        or ("referral"."ledger_entries"."listing_id" is not null
          and "referral"."ledger_entries"."listing_kind" is not null
          and "referral"."ledger_entries"."referred_user_id" is not null)),
	CONSTRAINT "reversal_names_its_award" CHECK ("referral"."ledger_entries"."entry_type" <> 'reversal' or "referral"."ledger_entries"."reverses_entry_id" is not null),
	CONSTRAINT "withdrawal_names_its_request" CHECK ("referral"."ledger_entries"."entry_type" <> 'withdrawal' or "referral"."ledger_entries"."withdrawal_id" is not null),
	CONSTRAINT "reverses_only_on_reversal" CHECK ("referral"."ledger_entries"."entry_type" = 'reversal' or "referral"."ledger_entries"."reverses_entry_id" is null),
	CONSTRAINT "withdrawal_id_only_on_withdrawal" CHECK ("referral"."ledger_entries"."entry_type" = 'withdrawal' or "referral"."ledger_entries"."withdrawal_id" is null)
);
--> statement-breakpoint
CREATE TABLE "referral"."settings" (
	"id" boolean PRIMARY KEY DEFAULT true NOT NULL,
	"points_per_approved_listing" integer DEFAULT 400 NOT NULL,
	"withdrawal_threshold_points" integer DEFAULT 2000 NOT NULL,
	"is_redemption_paused_globally" boolean DEFAULT false NOT NULL,
	"updated_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "settings_id_check" CHECK ("referral"."settings"."id"),
	CONSTRAINT "settings_points_per_approved_listing_check" CHECK ("referral"."settings"."points_per_approved_listing" > 0),
	CONSTRAINT "settings_withdrawal_threshold_points_check" CHECK ("referral"."settings"."withdrawal_threshold_points" >= 0)
);
--> statement-breakpoint
CREATE TABLE "referral"."withdrawals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"agent_code" text NOT NULL,
	"points" integer NOT NULL,
	"status" "referral"."withdrawal_status" DEFAULT 'requested' NOT NULL,
	"note" text,
	"settled_by" uuid,
	"requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	"settled_at" timestamp with time zone,
	CONSTRAINT "withdrawals_points_check" CHECK ("referral"."withdrawals"."points" > 0)
);
--> statement-breakpoint
CREATE TABLE "trades"."providers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"listing_code" text NOT NULL,
	"posted_by_user_id" uuid NOT NULL,
	"status" "trades"."listing_status" DEFAULT 'draft' NOT NULL,
	"business_name" text NOT NULL,
	"category" "trades"."service_category" NOT NULL,
	"about" text DEFAULT '' NOT NULL,
	"locality" text NOT NULL,
	"city" text NOT NULL,
	"pincode" text,
	"latitude" double precision,
	"longitude" double precision,
	"experience_years" smallint DEFAULT 0 NOT NULL,
	"projects_completed" integer DEFAULT 0 NOT NULL,
	"rating_sum" integer DEFAULT 0 NOT NULL,
	"rating_count" integer DEFAULT 0 NOT NULL,
	"is_verified" boolean DEFAULT false NOT NULL,
	"referral_code" text,
	"reviewer_feedback" text,
	"reviewed_by" uuid,
	"reviewed_at" timestamp with time zone,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "providers_listing_code_unique" UNIQUE("listing_code"),
	CONSTRAINT "providers_latitude_check" CHECK ("trades"."providers"."latitude" between -90 and 90),
	CONSTRAINT "providers_longitude_check" CHECK ("trades"."providers"."longitude" between -180 and 180),
	CONSTRAINT "providers_experience_years_check" CHECK ("trades"."providers"."experience_years" >= 0),
	CONSTRAINT "providers_projects_completed_check" CHECK ("trades"."providers"."projects_completed" >= 0),
	CONSTRAINT "providers_rating_sum_check" CHECK ("trades"."providers"."rating_sum" >= 0),
	CONSTRAINT "providers_rating_count_check" CHECK ("trades"."providers"."rating_count" >= 0)
);
--> statement-breakpoint
ALTER TABLE "estate"."listing_documents" ADD CONSTRAINT "listing_documents_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "estate"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "estate"."listing_media" ADD CONSTRAINT "listing_media_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "estate"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_posted_by_user_id_users_id_fk" FOREIGN KEY ("posted_by_user_id") REFERENCES "identity"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_pincode_pincodes_pincode_fk" FOREIGN KEY ("pincode") REFERENCES "geo"."pincodes"("pincode") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "identity"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "geo"."delivery_rates" ADD CONSTRAINT "delivery_rates_pincode_pincodes_pincode_fk" FOREIGN KEY ("pincode") REFERENCES "geo"."pincodes"("pincode") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."agent_applications" ADD CONSTRAINT "agent_applications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."agent_applications" ADD CONSTRAINT "agent_applications_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "identity"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "referral"."agents" ADD CONSTRAINT "agents_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "referral"."ledger_entries" ADD CONSTRAINT "ledger_entries_agent_code_agents_code_fk" FOREIGN KEY ("agent_code") REFERENCES "referral"."agents"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "referral"."ledger_entries" ADD CONSTRAINT "ledger_entries_referred_user_id_users_id_fk" FOREIGN KEY ("referred_user_id") REFERENCES "identity"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "referral"."ledger_entries" ADD CONSTRAINT "ledger_entries_withdrawal_id_withdrawals_id_fk" FOREIGN KEY ("withdrawal_id") REFERENCES "referral"."withdrawals"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "referral"."ledger_entries" ADD CONSTRAINT "ledger_entries_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "identity"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "referral"."ledger_entries" ADD CONSTRAINT "ledger_entries_reverses_entry_id_ledger_entries_id_fk" FOREIGN KEY ("reverses_entry_id") REFERENCES "referral"."ledger_entries"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "referral"."settings" ADD CONSTRAINT "settings_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "identity"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "referral"."withdrawals" ADD CONSTRAINT "withdrawals_agent_code_agents_code_fk" FOREIGN KEY ("agent_code") REFERENCES "referral"."agents"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "referral"."withdrawals" ADD CONSTRAINT "withdrawals_settled_by_users_id_fk" FOREIGN KEY ("settled_by") REFERENCES "identity"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trades"."providers" ADD CONSTRAINT "providers_posted_by_user_id_users_id_fk" FOREIGN KEY ("posted_by_user_id") REFERENCES "identity"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trades"."providers" ADD CONSTRAINT "providers_pincode_pincodes_pincode_fk" FOREIGN KEY ("pincode") REFERENCES "geo"."pincodes"("pincode") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trades"."providers" ADD CONSTRAINT "providers_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "identity"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "listing_documents_listing_idx" ON "estate"."listing_documents" USING btree ("listing_id");--> statement-breakpoint
CREATE INDEX "listing_media_listing_idx" ON "estate"."listing_media" USING btree ("listing_id","sort_order");--> statement-breakpoint
CREATE UNIQUE INDEX "listing_media_one_cover_idx" ON "estate"."listing_media" USING btree ("listing_id") WHERE "estate"."listing_media"."is_cover";--> statement-breakpoint
CREATE INDEX "listings_browse_idx" ON "estate"."listings" USING btree ("city","purpose","property_type","published_at" DESC NULLS FIRST) WHERE "estate"."listings"."status" = 'published';--> statement-breakpoint
CREATE INDEX "listings_posted_by_idx" ON "estate"."listings" USING btree ("posted_by_user_id","updated_at" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "listings_moderation_idx" ON "estate"."listings" USING btree ("status","created_at") WHERE "estate"."listings"."status" in ('pending_review', 'under_review');--> statement-breakpoint
CREATE INDEX "listings_coords_idx" ON "estate"."listings" USING btree ("latitude","longitude") WHERE "estate"."listings"."status" = 'published';--> statement-breakpoint
CREATE INDEX "pincodes_state_district_idx" ON "geo"."pincodes" USING btree ("state","district");--> statement-breakpoint
CREATE INDEX "pincodes_coords_idx" ON "geo"."pincodes" USING btree ("latitude","longitude");--> statement-breakpoint
CREATE INDEX "agent_applications_status_idx" ON "identity"."agent_applications" USING btree ("status","submitted_at" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "otp_challenges_phone_idx" ON "identity"."otp_challenges" USING btree ("phone","created_at" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "sessions_user_id_idx" ON "identity"."sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "sessions_expires_at_idx" ON "identity"."sessions" USING btree ("expires_at") WHERE "identity"."sessions"."revoked_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "ledger_one_reversal_per_award_idx" ON "referral"."ledger_entries" USING btree ("reverses_entry_id") WHERE "referral"."ledger_entries"."reverses_entry_id" is not null;--> statement-breakpoint
CREATE INDEX "ledger_agent_idx" ON "referral"."ledger_entries" USING btree ("agent_code","created_at" DESC NULLS FIRST);--> statement-breakpoint
CREATE UNIQUE INDEX "ledger_one_award_per_listing_idx" ON "referral"."ledger_entries" USING btree ("listing_id","listing_kind") WHERE "referral"."ledger_entries"."entry_type" = 'earn';--> statement-breakpoint
CREATE INDEX "withdrawals_agent_idx" ON "referral"."withdrawals" USING btree ("agent_code","requested_at" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "withdrawals_queue_idx" ON "referral"."withdrawals" USING btree ("requested_at") WHERE "referral"."withdrawals"."status" = 'requested';--> statement-breakpoint
CREATE INDEX "providers_browse_idx" ON "trades"."providers" USING btree ("city","category","published_at" DESC NULLS FIRST) WHERE "trades"."providers"."status" = 'published';--> statement-breakpoint
CREATE INDEX "providers_posted_by_idx" ON "trades"."providers" USING btree ("posted_by_user_id","updated_at" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "providers_coords_idx" ON "trades"."providers" USING btree ("latitude","longitude");--> statement-breakpoint
CREATE VIEW "referral"."agent_balances" AS (
    select
      a.code,
      a.agent_name,
      a.is_approved,
      a.is_removed,
      a.is_redemption_blocked,
      coalesce(sum(l.points), 0)::bigint as balance_points,
      coalesce(sum(l.points) filter (where l.points > 0), 0)::bigint as lifetime_earned_points,
      count(*) filter (where l.entry_type = 'earn') as approved_listings
    from referral.agents a
    left join referral.ledger_entries l on l.agent_code = a.code
    group by a.code
  );
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER users_set_updated_at
  BEFORE UPDATE ON identity.users
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
--> statement-breakpoint
CREATE TRIGGER agent_applications_set_updated_at
  BEFORE UPDATE ON identity.agent_applications
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
--> statement-breakpoint
CREATE TRIGGER listings_set_updated_at
  BEFORE UPDATE ON estate.listings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
--> statement-breakpoint
CREATE TRIGGER providers_set_updated_at
  BEFORE UPDATE ON trades.providers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
--> statement-breakpoint
CREATE TRIGGER agents_set_updated_at
  BEFORE UPDATE ON referral.agents
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
--> statement-breakpoint
INSERT INTO referral.settings (id) VALUES (TRUE) ON CONFLICT DO NOTHING;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION referral.reject_ledger_mutation()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION
    'referral.ledger_entries is append-only: append a reversal instead of %ing entry %',
    lower(TG_OP), COALESCE(OLD.id::text, '?');
END;
$$;
--> statement-breakpoint
CREATE TRIGGER ledger_entries_append_only
  BEFORE UPDATE OR DELETE ON referral.ledger_entries
  FOR EACH ROW EXECUTE FUNCTION referral.reject_ledger_mutation();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION referral.validate_ledger_entry()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
  agent_row       referral.agents%ROWTYPE;
  config          referral.settings%ROWTYPE;
  original        referral.ledger_entries%ROWTYPE;
  request         referral.withdrawals%ROWTYPE;
  balance_before  BIGINT;
BEGIN
  SELECT * INTO agent_row
    FROM referral.agents
   WHERE code = NEW.agent_code
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'unknown referral code %', NEW.agent_code;
  END IF;

  SELECT * INTO config FROM referral.settings WHERE id;

  SELECT COALESCE(SUM(points), 0) INTO balance_before
    FROM referral.ledger_entries
   WHERE agent_code = NEW.agent_code;

  IF agent_row.is_removed THEN
    RAISE EXCEPTION 'agent % is removed', NEW.agent_code;
  END IF;

  IF NEW.entry_type = 'earn' THEN
    IF NOT agent_row.is_approved THEN
      RAISE EXCEPTION 'agent % is not approved and cannot earn', NEW.agent_code;
    END IF;
    IF NEW.referred_user_id = agent_row.user_id THEN
      RAISE EXCEPTION 'agent % cannot earn on their own listing', NEW.agent_code;
    END IF;
    IF NEW.points <> config.points_per_approved_listing THEN
      RAISE EXCEPTION 'award must be % points, got %',
        config.points_per_approved_listing, NEW.points;
    END IF;

  ELSIF NEW.entry_type = 'reversal' THEN
    SELECT * INTO original
      FROM referral.ledger_entries
     WHERE id = NEW.reverses_entry_id;

    IF NOT FOUND OR original.entry_type <> 'earn' THEN
      RAISE EXCEPTION 'a reversal must point at an earn entry';
    END IF;
    IF original.agent_code <> NEW.agent_code THEN
      RAISE EXCEPTION 'cannot reverse agent %s entry against agent %',
        original.agent_code, NEW.agent_code;
    END IF;
    IF NEW.points <> -original.points THEN
      RAISE EXCEPTION 'reversal must be % points, got %', -original.points, NEW.points;
    END IF;

  ELSIF NEW.entry_type = 'withdrawal' THEN
    IF agent_row.is_redemption_blocked THEN
      RAISE EXCEPTION 'withdrawals are blocked on agent %', NEW.agent_code;
    END IF;
    IF config.is_redemption_paused_globally THEN
      RAISE EXCEPTION 'withdrawals are paused platform-wide';
    END IF;
    IF balance_before < config.withdrawal_threshold_points THEN
      RAISE EXCEPTION 'balance % is below the withdrawal threshold of %',
        balance_before, config.withdrawal_threshold_points;
    END IF;

    SELECT * INTO request
      FROM referral.withdrawals
     WHERE id = NEW.withdrawal_id;

    IF request.agent_code <> NEW.agent_code THEN
      RAISE EXCEPTION 'withdrawal request % belongs to agent %, not %',
        NEW.withdrawal_id, request.agent_code, NEW.agent_code;
    END IF;
    IF NEW.points <> -request.points THEN
      RAISE EXCEPTION 'withdrawal must be % points to match request %, got %',
        -request.points, NEW.withdrawal_id, NEW.points;
    END IF;
  END IF;

  IF balance_before + NEW.points < 0 THEN
    RAISE EXCEPTION 'entry would take agent % to a balance of % points',
      NEW.agent_code, balance_before + NEW.points;
  END IF;

  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER ledger_entries_validate
  BEFORE INSERT ON referral.ledger_entries
  FOR EACH ROW EXECUTE FUNCTION referral.validate_ledger_entry();
