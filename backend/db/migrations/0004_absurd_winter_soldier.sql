ALTER TABLE "catalogue"."skus" ADD COLUMN "image_url" text;--> statement-breakpoint
ALTER TABLE "catalogue"."skus" ADD COLUMN "badge" text;--> statement-breakpoint
ALTER TABLE "catalogue"."skus" ADD COLUMN "delivery_time" text;--> statement-breakpoint
ALTER TABLE "catalogue"."skus" ADD COLUMN "is_qr_verified" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "catalogue"."skus" ADD COLUMN "rating_sum" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "catalogue"."skus" ADD COLUMN "rating_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "catalogue"."skus" ADD CONSTRAINT "skus_rating_sum_check" CHECK ("catalogue"."skus"."rating_sum" >= 0);--> statement-breakpoint
ALTER TABLE "catalogue"."skus" ADD CONSTRAINT "skus_rating_count_check" CHECK ("catalogue"."skus"."rating_count" >= 0);--> statement-breakpoint
ALTER TABLE "catalogue"."skus" ADD CONSTRAINT "skus_rating_needs_raters" CHECK ("catalogue"."skus"."rating_count" > 0 or "catalogue"."skus"."rating_sum" = 0);