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
ALTER TABLE "catalogue"."product_group_suggestions" ADD CONSTRAINT "product_group_suggestions_category_categories_slug_fk" FOREIGN KEY ("category") REFERENCES "catalogue"."categories"("slug") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalogue"."product_group_suggestions" ADD CONSTRAINT "product_group_suggestions_brand_brands_slug_fk" FOREIGN KEY ("brand") REFERENCES "catalogue"."brands"("slug") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalogue"."product_group_suggestions" ADD CONSTRAINT "product_group_suggestions_group_id_product_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "catalogue"."product_groups"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalogue"."product_group_suggestions" ADD CONSTRAINT "product_group_suggestions_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "identity"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "product_group_suggestions_fingerprint_idx" ON "catalogue"."product_group_suggestions" USING btree ("fingerprint");--> statement-breakpoint
CREATE INDEX "product_group_suggestions_status_idx" ON "catalogue"."product_group_suggestions" USING btree ("status","created_at");