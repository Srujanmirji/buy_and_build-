ALTER TABLE "catalogue"."skus" ADD COLUMN "specs" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "catalogue"."skus" ADD COLUMN "description" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "catalogue"."skus" ADD COLUMN "hsn_code" text;--> statement-breakpoint
ALTER TABLE "catalogue"."skus" ADD CONSTRAINT "skus_hsn_code_check" CHECK ("catalogue"."skus"."hsn_code" ~ '^[0-9]{4,8}$');--> statement-breakpoint
ALTER TABLE "catalogue"."skus" ADD CONSTRAINT "skus_specs_is_list" CHECK (jsonb_typeof("catalogue"."skus"."specs") = 'array');