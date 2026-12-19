DROP INDEX "billing"."subscriptions_one_open_per_user";--> statement-breakpoint
ALTER TABLE "billing"."subscriptions" ADD COLUMN "plan" text DEFAULT 'viewer' NOT NULL;--> statement-breakpoint
ALTER TABLE "premium"."settings" ADD COLUMN "owner_price_paise" bigint DEFAULT 49900 NOT NULL;--> statement-breakpoint
ALTER TABLE "premium"."settings" ADD COLUMN "is_owner_billing_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "reveals"."contact_reveals" ADD COLUMN "is_free" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "subscriptions_one_open_per_user_plan" ON "billing"."subscriptions" USING btree ("user_id","plan") WHERE "billing"."subscriptions"."status" in ('pending', 'active', 'on_hold');--> statement-breakpoint
ALTER TABLE "billing"."subscriptions" ADD CONSTRAINT "subscriptions_plan_check" CHECK ("billing"."subscriptions"."plan" in ('viewer', 'owner'));--> statement-breakpoint
ALTER TABLE "premium"."settings" ADD CONSTRAINT "premium_settings_owner_price_paise_check" CHECK ("premium"."settings"."owner_price_paise" > 0);