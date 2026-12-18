CREATE TABLE "catalogue"."subcategories" (
	"slug" text PRIMARY KEY NOT NULL,
	"category_slug" text NOT NULL,
	"name" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "subcategories_slug_check" CHECK ("catalogue"."subcategories"."slug" ~ '^[a-z0-9_]{2,40}$'),
	CONSTRAINT "subcategories_name_check" CHECK (length(btrim("catalogue"."subcategories"."name")) between 2 and 60)
);
--> statement-breakpoint
ALTER TABLE "catalogue"."skus" ADD COLUMN "subcategory" text;--> statement-breakpoint
ALTER TABLE "catalogue"."subcategories" ADD CONSTRAINT "subcategories_category_slug_categories_slug_fk" FOREIGN KEY ("category_slug") REFERENCES "catalogue"."categories"("slug") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "subcategories_category_idx" ON "catalogue"."subcategories" USING btree ("category_slug","sort_order");--> statement-breakpoint
ALTER TABLE "catalogue"."skus" ADD CONSTRAINT "skus_subcategory_subcategories_slug_fk" FOREIGN KEY ("subcategory") REFERENCES "catalogue"."subcategories"("slug") ON DELETE no action ON UPDATE no action;