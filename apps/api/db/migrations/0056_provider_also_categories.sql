-- Every statement here is safe to run twice. Production already has this column, index and
-- constraint (they were applied from a branch before this file reached main), and the
-- migrator will still run it once, because its timestamp is newer than the last one applied.
ALTER TABLE "trades"."providers" ADD COLUMN IF NOT EXISTS "also_categories" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "providers_also_categories_idx" ON "trades"."providers" USING gin ("also_categories");--> statement-breakpoint
ALTER TABLE "trades"."providers" DROP CONSTRAINT IF EXISTS "providers_also_categories_check";--> statement-breakpoint
ALTER TABLE "trades"."providers" ADD CONSTRAINT "providers_also_categories_check" CHECK (cardinality("trades"."providers"."also_categories") <= 10);
