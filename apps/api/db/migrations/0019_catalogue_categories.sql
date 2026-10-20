CREATE TABLE "catalogue"."categories" (
	"slug" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "categories_slug_check" CHECK ("catalogue"."categories"."slug" ~ '^[a-z0-9_]{2,40}$'),
	CONSTRAINT "categories_name_check" CHECK (length(btrim("catalogue"."categories"."name")) between 2 and 60)
);
--> statement-breakpoint
/*
 * Seed the categories before anything points at them.
 *
 * drizzle-kit writes the column conversion and the foreign key and nothing in
 * between, so as generated this migration adds a key with nothing to reference
 * and every existing product violates it on the spot.
 *
 * The eight are the values the dropped enum held, with the names a person
 * reads. Order is in tens so the admin can insert a category between two
 * without renumbering the rest.
 */
INSERT INTO "catalogue"."categories" ("slug", "name", "sort_order") VALUES
  ('cement',       'Cement & binders',        10),
  ('steel',        'Steel & reinforcement',   20),
  ('plywood',      'Plywood & boards',        30),
  ('paints',       'Paints & finishes',       40),
  ('electrical',   'Electrical',              50),
  ('plumbing',     'Plumbing & sanitaryware', 60),
  ('hardware',     'Hardware & fittings',     70),
  ('kitchen_bath', 'Kitchen & bath',          80)
ON CONFLICT ("slug") DO NOTHING;--> statement-breakpoint
/*
 * And anything else already in use, in case a value reached this table that
 * the enum outgrew. A category invented here is better than a migration that
 * fails on the foreign key, and the admin can rename it afterwards.
 */
INSERT INTO "catalogue"."categories" ("slug", "name", "sort_order")
SELECT DISTINCT s."category"::text,
       initcap(replace(s."category"::text, '_', ' ')),
       900
FROM "catalogue"."skus" AS s
ON CONFLICT ("slug") DO NOTHING;--> statement-breakpoint
ALTER TABLE "catalogue"."skus" ALTER COLUMN "category" SET DATA TYPE text;--> statement-breakpoint
CREATE INDEX "categories_browse_idx" ON "catalogue"."categories" USING btree ("is_active","sort_order");--> statement-breakpoint
ALTER TABLE "catalogue"."skus" ADD CONSTRAINT "skus_category_categories_slug_fk" FOREIGN KEY ("category") REFERENCES "catalogue"."categories"("slug") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
DROP TYPE "catalogue"."sku_category";