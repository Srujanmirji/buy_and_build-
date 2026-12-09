ALTER TABLE "orders"."orders" RENAME COLUMN "razorpay_order_id" TO "gateway_order_id";--> statement-breakpoint
ALTER TABLE "orders"."orders" RENAME COLUMN "razorpay_payment_id" TO "gateway_payment_id";--> statement-breakpoint
ALTER TABLE "orders"."orders" DROP CONSTRAINT "orders_paid_needs_evidence";--> statement-breakpoint
DROP INDEX "orders"."orders_one_order_per_payment_idx";--> statement-breakpoint
CREATE UNIQUE INDEX "orders_one_order_per_payment_idx" ON "orders"."orders" USING btree ("gateway_payment_id") WHERE "orders"."orders"."gateway_payment_id" is not null;--> statement-breakpoint
ALTER TABLE "orders"."orders" ADD CONSTRAINT "orders_paid_needs_evidence" CHECK ("orders"."orders"."payment_status" <> 'paid'
        or ("orders"."orders"."gateway_payment_id" is not null and "orders"."orders"."paid_at" is not null));