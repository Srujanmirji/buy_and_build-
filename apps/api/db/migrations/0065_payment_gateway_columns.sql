ALTER TABLE "orders"."orders" DROP CONSTRAINT "orders_paid_needs_evidence";--> statement-breakpoint
DROP INDEX "orders"."orders_one_order_per_payment_idx";--> statement-breakpoint
ALTER TABLE "orders"."orders" ADD COLUMN "gateway_order_id" text;--> statement-breakpoint
ALTER TABLE "orders"."orders" ADD COLUMN "gateway_payment_id" text;--> statement-breakpoint
-- Copy Razorpay's ids across before the index and check are rebuilt on the
-- new columns. The old columns stay for one release (expand, then contract).
UPDATE "orders"."orders" SET "gateway_order_id" = "razorpay_order_id", "gateway_payment_id" = "razorpay_payment_id" WHERE "razorpay_order_id" IS NOT NULL OR "razorpay_payment_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "orders_one_order_per_payment_idx" ON "orders"."orders" USING btree ("gateway_payment_id") WHERE "orders"."orders"."gateway_payment_id" is not null;--> statement-breakpoint
ALTER TABLE "orders"."orders" ADD CONSTRAINT "orders_paid_needs_evidence" CHECK ("orders"."orders"."payment_status" <> 'paid'
        or ("orders"."orders"."gateway_payment_id" is not null and "orders"."orders"."paid_at" is not null));