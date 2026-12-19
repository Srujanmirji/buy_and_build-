ALTER TABLE "billing"."subscriptions" ADD COLUMN "gateway" text DEFAULT 'cashfree' NOT NULL;--> statement-breakpoint
ALTER TABLE "billing"."subscriptions" ADD COLUMN "product_id" text;--> statement-breakpoint
ALTER TABLE "billing"."subscriptions" ADD CONSTRAINT "subscriptions_gateway_check" CHECK ("billing"."subscriptions"."gateway" in ('cashfree', 'play'));