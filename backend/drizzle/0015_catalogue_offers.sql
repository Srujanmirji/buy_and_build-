CREATE TABLE "catalogue"."offers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sku_id" uuid NOT NULL,
	"seller_id" uuid,
	"price_paise" bigint NOT NULL,
	"mrp_paise" bigint,
	"in_stock" boolean DEFAULT true NOT NULL,
	"min_order_qty" integer DEFAULT 1 NOT NULL,
	"delivery_fee_paise" bigint,
	"free_above_paise" bigint,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "offers_price_paise_check" CHECK ("catalogue"."offers"."price_paise" > 0),
	CONSTRAINT "offers_mrp_paise_check" CHECK ("catalogue"."offers"."mrp_paise" is null or "catalogue"."offers"."mrp_paise" > 0),
	CONSTRAINT "offers_min_order_qty_check" CHECK ("catalogue"."offers"."min_order_qty" > 0),
	CONSTRAINT "offers_delivery_fee_check" CHECK ("catalogue"."offers"."delivery_fee_paise" is null or "catalogue"."offers"."delivery_fee_paise" >= 0),
	CONSTRAINT "offers_free_above_check" CHECK ("catalogue"."offers"."free_above_paise" is null or "catalogue"."offers"."free_above_paise" > 0)
);
--> statement-breakpoint
ALTER TABLE "catalogue"."skus" DROP CONSTRAINT "skus_price_paise_check";--> statement-breakpoint
ALTER TABLE "catalogue"."skus" DROP CONSTRAINT "skus_mrp_paise_check";--> statement-breakpoint
ALTER TABLE "catalogue"."skus" DROP CONSTRAINT "skus_min_order_qty_check";--> statement-breakpoint
ALTER TABLE "catalogue"."offers" ADD CONSTRAINT "offers_sku_id_skus_id_fk" FOREIGN KEY ("sku_id") REFERENCES "catalogue"."skus"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalogue"."offers" ADD CONSTRAINT "offers_seller_id_sellers_id_fk" FOREIGN KEY ("seller_id") REFERENCES "identity"."sellers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "offers_seller_sku_idx" ON "catalogue"."offers" USING btree ("sku_id","seller_id");--> statement-breakpoint
CREATE UNIQUE INDEX "offers_platform_sku_idx" ON "catalogue"."offers" USING btree ("sku_id") WHERE "catalogue"."offers"."seller_id" is null;--> statement-breakpoint
CREATE INDEX "offers_browse_idx" ON "catalogue"."offers" USING btree ("seller_id","is_active");--> statement-breakpoint
/*
 * Move the prices before the columns holding them are dropped.
 *
 * drizzle-kit writes the DROP COLUMN statements and nothing else, so without
 * this every price, MRP, stock flag and minimum order quantity in the
 * catalogue would be deleted rather than moved.
 *
 * seller_id is null: these twelve materials predate any seller existing, so
 * they are the platform's own stock. A null offer takes no commission and owes
 * nobody a payout. When the client names a real seller for them it is an
 * UPDATE, not another migration.
 */
INSERT INTO "catalogue"."offers"
  ("sku_id", "seller_id", "price_paise", "mrp_paise", "in_stock", "min_order_qty", "is_active")
SELECT "id", NULL, "price_paise", "mrp_paise", "in_stock", "min_order_qty", "is_active"
FROM "catalogue"."skus";--> statement-breakpoint
ALTER TABLE "catalogue"."skus" DROP COLUMN "price_paise";--> statement-breakpoint
ALTER TABLE "catalogue"."skus" DROP COLUMN "mrp_paise";--> statement-breakpoint
ALTER TABLE "catalogue"."skus" DROP COLUMN "in_stock";--> statement-breakpoint
ALTER TABLE "catalogue"."skus" DROP COLUMN "min_order_qty";