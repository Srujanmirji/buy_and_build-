CREATE SCHEMA "ads";
--> statement-breakpoint
CREATE TABLE "ads"."ads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"placement" text NOT NULL,
	"advertiser_name" text NOT NULL,
	"headline" text NOT NULL,
	"cta_label" text NOT NULL,
	"target_url" text NOT NULL,
	"city" text,
	"image_key" text,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"impressions" bigint DEFAULT 0 NOT NULL,
	"clicks" bigint DEFAULT 0 NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ads_placement_check" CHECK ("ads"."ads"."placement" IN ('property_detail_sidebar', 'property_search_inline', 'property_search_sidebar', 'properties_landing')),
	CONSTRAINT "ads_target_url_https" CHECK ("ads"."ads"."target_url" LIKE 'https://%'),
	CONSTRAINT "ads_window_check" CHECK ("ads"."ads"."ends_at" > "ads"."ads"."starts_at"),
	CONSTRAINT "ads_counts_check" CHECK ("ads"."ads"."impressions" >= 0 AND "ads"."ads"."clicks" >= 0)
);
--> statement-breakpoint
ALTER TABLE "ads"."ads" ADD CONSTRAINT "ads_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "identity"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ads_live_idx" ON "ads"."ads" USING btree ("placement","ends_at") WHERE "ads"."ads"."is_active" AND "ads"."ads"."image_key" IS NOT NULL;