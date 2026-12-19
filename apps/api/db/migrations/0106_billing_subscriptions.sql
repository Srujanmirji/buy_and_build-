CREATE SCHEMA "billing";
--> statement-breakpoint
CREATE TABLE "billing"."subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"gateway_subscription_id" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"price_paise" bigint NOT NULL,
	"session_id" text,
	"current_period_end" timestamp with time zone,
	"cancel_requested_at" timestamp with time zone,
	"checked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "subscriptions_price_paise_check" CHECK ("billing"."subscriptions"."price_paise" > 0),
	CONSTRAINT "subscriptions_status_check" CHECK ("billing"."subscriptions"."status" in ('pending', 'active', 'on_hold', 'cancelled', 'expired'))
);
--> statement-breakpoint
ALTER TABLE "premium"."settings" ADD COLUMN "is_billing_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "premium"."settings" ADD COLUMN "member_monthly_reveals" smallint DEFAULT 50 NOT NULL;--> statement-breakpoint
ALTER TABLE "billing"."subscriptions" ADD CONSTRAINT "subscriptions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "subscriptions_gateway_subscription_id_key" ON "billing"."subscriptions" USING btree ("gateway_subscription_id");--> statement-breakpoint
CREATE UNIQUE INDEX "subscriptions_one_open_per_user" ON "billing"."subscriptions" USING btree ("user_id") WHERE "billing"."subscriptions"."status" in ('pending', 'active', 'on_hold');--> statement-breakpoint
CREATE INDEX "subscriptions_reconcile_idx" ON "billing"."subscriptions" USING btree ("checked_at") WHERE "billing"."subscriptions"."status" in ('pending', 'active', 'on_hold', 'cancelled');--> statement-breakpoint
ALTER TABLE "premium"."settings" ADD CONSTRAINT "premium_settings_member_monthly_reveals_check" CHECK ("premium"."settings"."member_monthly_reveals" BETWEEN 1 AND 1000);