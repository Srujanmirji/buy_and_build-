CREATE TABLE "payouts"."settings" (
	"id" boolean PRIMARY KEY DEFAULT true NOT NULL,
	"hold_days" smallint DEFAULT 3 NOT NULL,
	"updated_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payouts_settings_id_check" CHECK ("payouts"."settings"."id"),
	CONSTRAINT "payouts_settings_hold_days_check" CHECK ("payouts"."settings"."hold_days" between 0 and 90)
);
--> statement-breakpoint
ALTER TABLE "orders"."orders" ADD COLUMN "payout_release_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "payouts"."settings" ADD CONSTRAINT "settings_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "identity"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- The settings row itself. `holdDays()` falls back to three without it, but a
-- number that exists only in code is one nobody can see or change from the
-- console, which is the whole reason this is a setting.
INSERT INTO "payouts"."settings" ("id", "hold_days") VALUES (true, 3)
  ON CONFLICT ("id") DO NOTHING;--> statement-breakpoint
-- Anything already delivered has no release date, and would sit in "awaiting
-- delivery" forever — money owed that nothing would ever mark payable. There
-- are none in production today; this is for any database where there are.
UPDATE "orders"."orders"
  SET "payout_release_at" = "delivered_at" + make_interval(days => 3)
  WHERE "delivered_at" IS NOT NULL AND "payout_release_at" IS NULL;
