/*
 * Nullable, then filled, then required.
 *
 * drizzle-kit writes `ADD COLUMN ... NOT NULL`, which cannot succeed on a
 * table that already has rows — every existing order line would need a value
 * that does not exist yet.
 *
 * Orders placed before this all bought the platform's own stock, because no
 * seller existed to buy from. Every one of those SKUs has exactly one
 * platform offer, created in 0015, so the line can be pointed at it.
 */
ALTER TABLE "orders"."order_items" ADD COLUMN "offer_id" uuid;--> statement-breakpoint
UPDATE "orders"."order_items" AS oi
SET "offer_id" = o."id"
FROM "catalogue"."offers" AS o
WHERE o."sku_id" = oi."sku_id" AND o."seller_id" IS NULL;--> statement-breakpoint
ALTER TABLE "orders"."order_items" ALTER COLUMN "offer_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "orders"."order_items" ADD COLUMN "seller_id" uuid;--> statement-breakpoint
ALTER TABLE "orders"."order_items" ADD COLUMN "commission_bp" smallint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "orders"."order_items" ADD COLUMN "commission_paise" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "orders"."orders" ADD COLUMN "seller_id" uuid;--> statement-breakpoint
ALTER TABLE "orders"."order_items" ADD CONSTRAINT "order_items_offer_id_offers_id_fk" FOREIGN KEY ("offer_id") REFERENCES "catalogue"."offers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders"."order_items" ADD CONSTRAINT "order_items_seller_id_sellers_id_fk" FOREIGN KEY ("seller_id") REFERENCES "identity"."sellers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders"."orders" ADD CONSTRAINT "orders_seller_id_sellers_id_fk" FOREIGN KEY ("seller_id") REFERENCES "identity"."sellers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "order_items_by_seller_idx" ON "orders"."order_items" USING btree ("seller_id");--> statement-breakpoint
ALTER TABLE "orders"."order_items" ADD CONSTRAINT "order_items_commission_bp_check" CHECK ("orders"."order_items"."commission_bp" between 0 and 10000);--> statement-breakpoint
ALTER TABLE "orders"."order_items" ADD CONSTRAINT "order_items_commission_within_line" CHECK ("orders"."order_items"."commission_paise" between 0 and "orders"."order_items"."line_subtotal_paise");