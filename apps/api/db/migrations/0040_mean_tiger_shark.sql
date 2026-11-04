CREATE TYPE "estate"."construction_status" AS ENUM('upcoming', 'under_construction', 'ready');--> statement-breakpoint
CREATE TYPE "estate"."project_status" AS ENUM('draft', 'pending_review', 'published', 'changes_required', 'archived');--> statement-breakpoint
ALTER TYPE "reveals"."reveal_subject" ADD VALUE 'project';--> statement-breakpoint
CREATE TABLE "estate"."builders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"logo_url" text,
	"established_year" smallint,
	"website" text,
	"managed_by_user_id" uuid NOT NULL,
	"is_verified" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "builders_slug_unique" UNIQUE("slug"),
	CONSTRAINT "builders_managed_by_user_id_unique" UNIQUE("managed_by_user_id"),
	CONSTRAINT "builders_slug_check" CHECK ("estate"."builders"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
	CONSTRAINT "builders_established_year_check" CHECK ("estate"."builders"."established_year" between 1900 and 2100),
	CONSTRAINT "builders_website_check" CHECK ("estate"."builders"."website" ~ '^https?://')
);
--> statement-breakpoint
CREATE TABLE "estate"."project_configurations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"property_type" "estate"."property_type" NOT NULL,
	"bedrooms" smallint,
	"carpet_area_sqft" integer,
	"built_up_area_sqft" integer,
	"price_paise_from" bigint,
	"price_paise_to" bigint,
	"sort_order" smallint DEFAULT 0 NOT NULL,
	CONSTRAINT "project_configurations_bedrooms_check" CHECK ("estate"."project_configurations"."bedrooms" >= 0),
	CONSTRAINT "project_configurations_carpet_check" CHECK ("estate"."project_configurations"."carpet_area_sqft" > 0),
	CONSTRAINT "project_configurations_built_up_check" CHECK ("estate"."project_configurations"."built_up_area_sqft" > 0),
	CONSTRAINT "project_configurations_price_from_check" CHECK ("estate"."project_configurations"."price_paise_from" > 0),
	CONSTRAINT "project_configurations_price_to_check" CHECK ("estate"."project_configurations"."price_paise_to" is null or "estate"."project_configurations"."price_paise_from" is null or "estate"."project_configurations"."price_paise_to" >= "estate"."project_configurations"."price_paise_from")
);
--> statement-breakpoint
CREATE TABLE "estate"."project_media" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"url" text NOT NULL,
	"storage_key" text NOT NULL,
	"content_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"is_cover" boolean DEFAULT false NOT NULL,
	"sort_order" smallint DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "project_media_kind_check" CHECK ("estate"."project_media"."kind" in ('photo', 'floor_plan'))
);
--> statement-breakpoint
CREATE TABLE "estate"."projects" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_code" text NOT NULL,
	"builder_id" uuid NOT NULL,
	"posted_by_user_id" uuid NOT NULL,
	"status" "estate"."project_status" DEFAULT 'draft' NOT NULL,
	"construction_status" "estate"."construction_status" NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"launch_date" date,
	"possession_date" date,
	"locality_public" text NOT NULL,
	"city" text NOT NULL,
	"state" text NOT NULL,
	"pincode" text,
	"latitude" double precision,
	"longitude" double precision,
	"land_area_sqft" integer,
	"tower_count" smallint,
	"total_units" integer,
	"amenities" text[] DEFAULT '{}'::text[] NOT NULL,
	"rera_number" text,
	"rera_state" text,
	"rera_verified_at" timestamp with time zone,
	"reviewer_feedback" text,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "projects_project_code_unique" UNIQUE("project_code"),
	CONSTRAINT "projects_latitude_check" CHECK ("estate"."projects"."latitude" between -90 and 90),
	CONSTRAINT "projects_longitude_check" CHECK ("estate"."projects"."longitude" between -180 and 180),
	CONSTRAINT "projects_land_area_check" CHECK ("estate"."projects"."land_area_sqft" > 0),
	CONSTRAINT "projects_tower_count_check" CHECK ("estate"."projects"."tower_count" > 0),
	CONSTRAINT "projects_total_units_check" CHECK ("estate"."projects"."total_units" > 0),
	CONSTRAINT "projects_rera_check" CHECK ("estate"."projects"."status" in ('draft', 'changes_required')
        or "estate"."projects"."construction_status" = 'ready'
        or ("estate"."projects"."rera_number" is not null and "estate"."projects"."rera_state" is not null))
);
--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD COLUMN "project_id" uuid;--> statement-breakpoint
ALTER TABLE "estate"."builders" ADD CONSTRAINT "builders_managed_by_user_id_users_id_fk" FOREIGN KEY ("managed_by_user_id") REFERENCES "identity"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "estate"."project_configurations" ADD CONSTRAINT "project_configurations_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "estate"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "estate"."project_media" ADD CONSTRAINT "project_media_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "estate"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "estate"."projects" ADD CONSTRAINT "projects_builder_id_builders_id_fk" FOREIGN KEY ("builder_id") REFERENCES "estate"."builders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "estate"."projects" ADD CONSTRAINT "projects_posted_by_user_id_users_id_fk" FOREIGN KEY ("posted_by_user_id") REFERENCES "identity"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "estate"."projects" ADD CONSTRAINT "projects_pincode_pincodes_pincode_fk" FOREIGN KEY ("pincode") REFERENCES "geo"."pincodes"("pincode") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "project_configurations_project_idx" ON "estate"."project_configurations" USING btree ("project_id","sort_order");--> statement-breakpoint
CREATE INDEX "project_media_project_idx" ON "estate"."project_media" USING btree ("project_id","sort_order");--> statement-breakpoint
CREATE UNIQUE INDEX "project_media_one_cover_idx" ON "estate"."project_media" USING btree ("project_id") WHERE "estate"."project_media"."is_cover";--> statement-breakpoint
CREATE INDEX "projects_browse_idx" ON "estate"."projects" USING btree ("city","published_at" DESC NULLS FIRST) WHERE "estate"."projects"."status" = 'published';--> statement-breakpoint
CREATE INDEX "projects_builder_idx" ON "estate"."projects" USING btree ("builder_id");--> statement-breakpoint
CREATE INDEX "projects_posted_by_idx" ON "estate"."projects" USING btree ("posted_by_user_id","updated_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "projects_moderation_idx" ON "estate"."projects" USING btree ("status","updated_at") WHERE "estate"."projects"."status" = 'pending_review';--> statement-breakpoint
CREATE INDEX "projects_coords_idx" ON "estate"."projects" USING btree ("latitude","longitude") WHERE "estate"."projects"."status" = 'published';--> statement-breakpoint
ALTER TABLE "estate"."listings" ADD CONSTRAINT "listings_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "estate"."projects"("id") ON DELETE set null ON UPDATE no action;