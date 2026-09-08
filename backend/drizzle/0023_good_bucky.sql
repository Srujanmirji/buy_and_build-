CREATE TABLE "catalogue"."brands" (
	"slug" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "brands_slug_check" CHECK ("catalogue"."brands"."slug" ~ '^[a-z0-9_]{2,60}$'),
	CONSTRAINT "brands_name_check" CHECK (length(btrim("catalogue"."brands"."name")) between 1 and 80)
);
--> statement-breakpoint
CREATE INDEX "brands_browse_idx" ON "catalogue"."brands" USING btree ("is_active","sort_order");--> statement-breakpoint
/*
 * Seed the brands, and point the products at them, before the key exists.
 *
 * drizzle-kit writes the table and the foreign key and nothing in between —
 * the fourth time in this project. As generated, every one of the six hundred
 * products violates the key the moment it is added, because `skus.brand` holds
 * a name like "UltraTech" and there is no slug for it to reference.
 *
 * The display name is the spelling used on the most products, so "Action TESA"
 * and "Action Tesa" become one brand under whichever the client actually typed
 * more often rather than whichever sorts first.
 *
 * Sort order in tens, so a brand can be inserted between two without
 * renumbering the rest — the same as categories.
 */
INSERT INTO "catalogue"."brands" ("slug", "name", "sort_order")
SELECT slug, name, row_number() over (order by products desc, name) * 10
  FROM (
    SELECT regexp_replace(btrim(lower(regexp_replace(brand, '[^a-zA-Z0-9]+', '_', 'g')), '_'), '_+', '_', 'g') AS slug,
           (array_agg(brand ORDER BY n DESC, brand))[1] AS name,
           sum(n) AS products
      FROM (SELECT brand, count(*) AS n FROM "catalogue"."skus" GROUP BY brand) AS spellings
     GROUP BY 1
  ) AS folded
ON CONFLICT ("slug") DO NOTHING;--> statement-breakpoint
/*
 * Rewrite every product to its brand's slug. Must happen before the foreign
 * key, or the key is added against values that do not exist yet.
 */
UPDATE "catalogue"."skus"
   SET "brand" = regexp_replace(btrim(lower(regexp_replace("brand", '[^a-zA-Z0-9]+', '_', 'g')), '_'), '_+', '_', 'g');--> statement-breakpoint
ALTER TABLE "catalogue"."skus" ADD CONSTRAINT "skus_brand_brands_slug_fk" FOREIGN KEY ("brand") REFERENCES "catalogue"."brands"("slug") ON DELETE no action ON UPDATE no action;