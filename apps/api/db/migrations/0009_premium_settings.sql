CREATE SCHEMA "premium";
--> statement-breakpoint
CREATE TABLE "premium"."settings" (
	"id" boolean PRIMARY KEY DEFAULT true NOT NULL,
	"is_enabled" boolean DEFAULT true NOT NULL,
	"price_paise" bigint NOT NULL,
	"free_trial_months" smallint DEFAULT 0 NOT NULL,
	"previous_price_paise" bigint,
	"price_changed_at" timestamp with time zone,
	"updated_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "premium_settings_id_check" CHECK ("premium"."settings"."id"),
	CONSTRAINT "premium_settings_price_paise_check" CHECK ("premium"."settings"."price_paise" > 0),
	CONSTRAINT "premium_settings_previous_price_paise_check" CHECK ("premium"."settings"."previous_price_paise" > 0),
	CONSTRAINT "premium_settings_free_trial_months_check" CHECK ("premium"."settings"."free_trial_months" >= 0),
	CONSTRAINT "premium_settings_price_change_is_complete" CHECK (("premium"."settings"."previous_price_paise" IS NULL) = ("premium"."settings"."price_changed_at" IS NULL))
);
--> statement-breakpoint
ALTER TABLE "identity"."users" ADD COLUMN "premium_notice_seen_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "premium"."settings" ADD CONSTRAINT "settings_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "identity"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- The singleton the app reads. Seeded with what the site was already telling
-- people (₹499/month) and the three free months the business is currently
-- giving away, so the first read matches reality instead of failing.
INSERT INTO "premium"."settings" ("id", "is_enabled", "price_paise", "free_trial_months")
VALUES (true, true, 49900, 3)
ON CONFLICT ("id") DO NOTHING;
