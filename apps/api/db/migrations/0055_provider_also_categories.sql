ALTER TABLE "trades"."providers" ADD COLUMN "also_categories" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
CREATE INDEX "providers_also_categories_idx" ON "trades"."providers" USING gin ("also_categories");--> statement-breakpoint
ALTER TABLE "trades"."providers" ADD CONSTRAINT "providers_also_categories_check" CHECK (cardinality("trades"."providers"."also_categories") <= 10);