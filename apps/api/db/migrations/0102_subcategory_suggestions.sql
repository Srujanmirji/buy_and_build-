CREATE TABLE "catalogue"."subcategory_suggestions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sku_id" uuid NOT NULL,
	"category_slug" text NOT NULL,
	"subcategory_slug" text NOT NULL,
	"matched" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "subcategory_suggestions_status_check" CHECK ("catalogue"."subcategory_suggestions"."status" in ('pending', 'approved', 'dismissed'))
);
--> statement-breakpoint
ALTER TABLE "catalogue"."subcategory_suggestions" ADD CONSTRAINT "subcategory_suggestions_sku_id_skus_id_fk" FOREIGN KEY ("sku_id") REFERENCES "catalogue"."skus"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalogue"."subcategory_suggestions" ADD CONSTRAINT "subcategory_suggestions_category_slug_categories_slug_fk" FOREIGN KEY ("category_slug") REFERENCES "catalogue"."categories"("slug") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalogue"."subcategory_suggestions" ADD CONSTRAINT "subcategory_suggestions_subcategory_slug_subcategories_slug_fk" FOREIGN KEY ("subcategory_slug") REFERENCES "catalogue"."subcategories"("slug") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalogue"."subcategory_suggestions" ADD CONSTRAINT "subcategory_suggestions_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "identity"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "subcategory_suggestions_product_idx" ON "catalogue"."subcategory_suggestions" USING btree ("sku_id","subcategory_slug");--> statement-breakpoint
CREATE INDEX "subcategory_suggestions_status_idx" ON "catalogue"."subcategory_suggestions" USING btree ("status","category_slug");