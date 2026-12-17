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
ALTER TABLE "catalogue"."skus" ADD COLUMN "group_id" uuid;--> statement-breakpoint
ALTER TABLE "catalogue"."skus" ADD COLUMN "option_values" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "catalogue"."product_groups" ADD CONSTRAINT "product_groups_category_categories_slug_fk" FOREIGN KEY ("category") REFERENCES "catalogue"."categories"("slug") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalogue"."product_groups" ADD CONSTRAINT "product_groups_brand_brands_slug_fk" FOREIGN KEY ("brand") REFERENCES "catalogue"."brands"("slug") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "product_groups_name_trgm_idx" ON "catalogue"."product_groups" USING gin ("name" gin_trgm_ops);--> statement-breakpoint
ALTER TABLE "catalogue"."skus" ADD CONSTRAINT "skus_group_id_product_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "catalogue"."product_groups"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "skus_group_options_idx" ON "catalogue"."skus" USING btree ("group_id","option_values") WHERE "catalogue"."skus"."group_id" is not null;--> statement-breakpoint
ALTER TABLE "catalogue"."offers" ADD CONSTRAINT "offers_dispatch_days_check" CHECK ("catalogue"."offers"."dispatch_days" between 0 and 60);--> statement-breakpoint
ALTER TABLE "catalogue"."skus" ADD CONSTRAINT "skus_option_values_is_object" CHECK (jsonb_typeof("catalogue"."skus"."option_values") = 'object');