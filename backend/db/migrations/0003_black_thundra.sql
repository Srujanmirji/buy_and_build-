CREATE SCHEMA "catalogue";
--> statement-breakpoint
CREATE SCHEMA "orders";
--> statement-breakpoint
CREATE TYPE "catalogue"."sku_category" AS ENUM('cement', 'steel', 'plywood', 'paints', 'electrical', 'plumbing', 'hardware', 'kitchen_bath');--> statement-breakpoint
CREATE TYPE "orders"."order_status" AS ENUM('placed', 'confirmed', 'dispatched', 'delivered', 'cancelled');--> statement-breakpoint
CREATE TABLE "catalogue"."skus" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sku_code" text NOT NULL,
	"name" text NOT NULL,
	"category" "catalogue"."sku_category" NOT NULL,
	"brand" text NOT NULL,
	"specification" text DEFAULT '' NOT NULL,
	"price_paise" bigint NOT NULL,
	"mrp_paise" bigint,
	"unit" text NOT NULL,
	"gst_rate_bp" smallint DEFAULT 1800 NOT NULL,
	"in_stock" boolean DEFAULT true NOT NULL,
	"min_order_qty" integer DEFAULT 1 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "skus_sku_code_unique" UNIQUE("sku_code"),
	CONSTRAINT "skus_price_paise_check" CHECK ("catalogue"."skus"."price_paise" > 0),
	CONSTRAINT "skus_mrp_paise_check" CHECK ("catalogue"."skus"."mrp_paise" is null or "catalogue"."skus"."mrp_paise" > 0),
	CONSTRAINT "skus_gst_rate_bp_check" CHECK ("catalogue"."skus"."gst_rate_bp" between 0 and 10000),
	CONSTRAINT "skus_min_order_qty_check" CHECK ("catalogue"."skus"."min_order_qty" > 0)
);
--> statement-breakpoint
CREATE TABLE "orders"."order_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"sku_id" uuid NOT NULL,
	"sku_code" text NOT NULL,
	"name" text NOT NULL,
	"unit" text NOT NULL,
	"unit_price_paise" bigint NOT NULL,
	"gst_rate_bp" smallint NOT NULL,
	"quantity" integer NOT NULL,
	"line_subtotal_paise" bigint NOT NULL,
	"line_gst_paise" bigint NOT NULL,
	CONSTRAINT "order_items_quantity_check" CHECK ("orders"."order_items"."quantity" > 0),
	CONSTRAINT "order_items_unit_price_paise_check" CHECK ("orders"."order_items"."unit_price_paise" > 0),
	CONSTRAINT "order_items_gst_rate_bp_check" CHECK ("orders"."order_items"."gst_rate_bp" between 0 and 10000),
	CONSTRAINT "order_items_line_subtotal_is_price_times_quantity" CHECK ("orders"."order_items"."line_subtotal_paise" = "orders"."order_items"."unit_price_paise" * "orders"."order_items"."quantity")
);
--> statement-breakpoint
CREATE TABLE "orders"."orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_code" text NOT NULL,
	"user_id" uuid NOT NULL,
	"status" "orders"."order_status" DEFAULT 'placed' NOT NULL,
	"delivery_name" text NOT NULL,
	"delivery_phone" text NOT NULL,
	"delivery_pincode" text NOT NULL,
	"delivery_address" text NOT NULL,
	"delivery_slot" text NOT NULL,
	"subtotal_paise" bigint NOT NULL,
	"gst_paise" bigint NOT NULL,
	"delivery_paise" bigint NOT NULL,
	"total_paise" bigint NOT NULL,
	"placed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "orders_order_code_unique" UNIQUE("order_code"),
	CONSTRAINT "orders_subtotal_paise_check" CHECK ("orders"."orders"."subtotal_paise" > 0),
	CONSTRAINT "orders_gst_paise_check" CHECK ("orders"."orders"."gst_paise" >= 0),
	CONSTRAINT "orders_delivery_paise_check" CHECK ("orders"."orders"."delivery_paise" >= 0),
	CONSTRAINT "orders_total_is_sum_of_parts" CHECK ("orders"."orders"."total_paise" = "orders"."orders"."subtotal_paise" + "orders"."orders"."gst_paise" + "orders"."orders"."delivery_paise"),
	CONSTRAINT "orders_delivery_phone_check" CHECK ("orders"."orders"."delivery_phone" ~ '^[6-9][0-9]{9}$')
);
--> statement-breakpoint
ALTER TABLE "orders"."order_items" ADD CONSTRAINT "order_items_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "orders"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders"."order_items" ADD CONSTRAINT "order_items_sku_id_skus_id_fk" FOREIGN KEY ("sku_id") REFERENCES "catalogue"."skus"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders"."orders" ADD CONSTRAINT "orders_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders"."orders" ADD CONSTRAINT "orders_delivery_pincode_pincodes_pincode_fk" FOREIGN KEY ("delivery_pincode") REFERENCES "geo"."pincodes"("pincode") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "skus_browse_idx" ON "catalogue"."skus" USING btree ("category","is_active");--> statement-breakpoint
CREATE INDEX "order_items_by_order_idx" ON "orders"."order_items" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "orders_by_user_idx" ON "orders"."orders" USING btree ("user_id","placed_at" DESC NULLS LAST);