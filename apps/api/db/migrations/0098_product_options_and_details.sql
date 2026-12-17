CREATE TABLE "catalogue"."product_group_suggestions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"category" text NOT NULL,
	"brand" text NOT NULL,
	"option_names" text[] NOT NULL,
	"options" jsonb NOT NULL,
	"fingerprint" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"group_id" uuid,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "product_group_suggestions_status_check" CHECK ("catalogue"."product_group_suggestions"."status" in ('pending', 'approved', 'dismissed')),
	CONSTRAINT "product_group_suggestions_options_is_list" CHECK (jsonb_typeof("catalogue"."product_group_suggestions"."options") = 'array')
);
--> statement-breakpoint
CREATE TABLE "catalogue"."product_groups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"category" text NOT NULL,
	"brand" text NOT NULL,
	"option_names" text[] NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "product_groups_option_names_check" CHECK (cardinality("catalogue"."product_groups"."option_names") between 1 and 3)
);
--> statement-breakpoint
ALTER TABLE "catalogue"."offers" ADD COLUMN "dispatch_days" smallint;--> statement-breakpoint
ALTER TABLE "catalogue"."skus" ADD COLUMN "specs" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "catalogue"."skus" ADD COLUMN "description" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "catalogue"."skus" ADD COLUMN "features" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "catalogue"."skus" ADD COLUMN "hsn_code" text;--> statement-breakpoint
ALTER TABLE "catalogue"."skus" ADD COLUMN "group_id" uuid;--> statement-breakpoint
ALTER TABLE "catalogue"."skus" ADD COLUMN "option_values" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "catalogue"."product_group_suggestions" ADD CONSTRAINT "product_group_suggestions_category_categories_slug_fk" FOREIGN KEY ("category") REFERENCES "catalogue"."categories"("slug") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalogue"."product_group_suggestions" ADD CONSTRAINT "product_group_suggestions_brand_brands_slug_fk" FOREIGN KEY ("brand") REFERENCES "catalogue"."brands"("slug") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalogue"."product_group_suggestions" ADD CONSTRAINT "product_group_suggestions_group_id_product_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "catalogue"."product_groups"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalogue"."product_group_suggestions" ADD CONSTRAINT "product_group_suggestions_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "identity"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalogue"."product_groups" ADD CONSTRAINT "product_groups_category_categories_slug_fk" FOREIGN KEY ("category") REFERENCES "catalogue"."categories"("slug") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalogue"."product_groups" ADD CONSTRAINT "product_groups_brand_brands_slug_fk" FOREIGN KEY ("brand") REFERENCES "catalogue"."brands"("slug") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "product_group_suggestions_fingerprint_idx" ON "catalogue"."product_group_suggestions" USING btree ("fingerprint");--> statement-breakpoint
CREATE INDEX "product_group_suggestions_status_idx" ON "catalogue"."product_group_suggestions" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "product_groups_name_trgm_idx" ON "catalogue"."product_groups" USING gin ("name" gin_trgm_ops);--> statement-breakpoint
ALTER TABLE "catalogue"."skus" ADD CONSTRAINT "skus_group_id_product_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "catalogue"."product_groups"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "skus_group_options_idx" ON "catalogue"."skus" USING btree ("group_id","option_values") WHERE "catalogue"."skus"."group_id" is not null;--> statement-breakpoint
ALTER TABLE "catalogue"."offers" ADD CONSTRAINT "offers_dispatch_days_check" CHECK ("catalogue"."offers"."dispatch_days" between 0 and 60);--> statement-breakpoint
ALTER TABLE "catalogue"."skus" ADD CONSTRAINT "skus_hsn_code_check" CHECK ("catalogue"."skus"."hsn_code" ~ '^[0-9]{4,8}$');--> statement-breakpoint
ALTER TABLE "catalogue"."skus" ADD CONSTRAINT "skus_specs_is_list" CHECK (jsonb_typeof("catalogue"."skus"."specs") = 'array');--> statement-breakpoint
ALTER TABLE "catalogue"."skus" ADD CONSTRAINT "skus_features_is_list" CHECK (jsonb_typeof("catalogue"."skus"."features") = 'array');--> statement-breakpoint
ALTER TABLE "catalogue"."skus" ADD CONSTRAINT "skus_option_values_is_object" CHECK (jsonb_typeof("catalogue"."skus"."option_values") = 'object');