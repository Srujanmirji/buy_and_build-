CREATE TYPE "orders"."payment_status" AS ENUM('unpaid', 'pending', 'paid', 'failed', 'refunded');--> statement-breakpoint
ALTER TABLE "orders"."orders" ADD COLUMN "payment_status" "orders"."payment_status" DEFAULT 'unpaid' NOT NULL;--> statement-breakpoint
ALTER TABLE "orders"."orders" ADD COLUMN "razorpay_order_id" text;--> statement-breakpoint
ALTER TABLE "orders"."orders" ADD COLUMN "razorpay_payment_id" text;--> statement-breakpoint
ALTER TABLE "orders"."orders" ADD COLUMN "paid_at" timestamp with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "orders_one_order_per_payment_idx" ON "orders"."orders" USING btree ("razorpay_payment_id") WHERE "orders"."orders"."razorpay_payment_id" is not null;--> statement-breakpoint
ALTER TABLE "orders"."orders" ADD CONSTRAINT "orders_paid_needs_evidence" CHECK ("orders"."orders"."payment_status" <> 'paid'
        or ("orders"."orders"."razorpay_payment_id" is not null and "orders"."orders"."paid_at" is not null));