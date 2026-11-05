-- The trigram operator class the indexes below are built with.
CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
CREATE INDEX "skus_name_trgm_idx" ON "catalogue"."skus" USING gin ("name" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "skus_brand_trgm_idx" ON "catalogue"."skus" USING gin ("brand" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "skus_sku_code_trgm_idx" ON "catalogue"."skus" USING gin ("sku_code" gin_trgm_ops);