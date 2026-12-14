CREATE TYPE "orders"."enquiry_status" AS ENUM('new', 'called', 'closed');--> statement-breakpoint
CREATE TABLE "orders"."material_enquiries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"seller_id" uuid NOT NULL,
	"sku_code" text,
	"product_name" text,
	"unit" text,
	"quantity" integer,
	"pincode" text NOT NULL,
	"message" text,
	"status" "orders"."enquiry_status" DEFAULT 'new' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "material_enquiries_once" UNIQUE NULLS NOT DISTINCT("user_id","seller_id","sku_code"),
	CONSTRAINT "material_enquiries_quantity_positive" CHECK ("orders"."material_enquiries"."quantity" is null or "orders"."material_enquiries"."quantity" > 0),
	CONSTRAINT "material_enquiries_pincode_format" CHECK ("orders"."material_enquiries"."pincode" ~ '^[1-9][0-9]{5}$'),
	CONSTRAINT "material_enquiries_message_length" CHECK ("orders"."material_enquiries"."message" is null or char_length("orders"."material_enquiries"."message") <= 500)
);
--> statement-breakpoint
ALTER TABLE "notifications"."notifications" DROP CONSTRAINT "notifications_kind_check";--> statement-breakpoint
ALTER TABLE "orders"."material_enquiries" ADD CONSTRAINT "material_enquiries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders"."material_enquiries" ADD CONSTRAINT "material_enquiries_seller_id_sellers_id_fk" FOREIGN KEY ("seller_id") REFERENCES "identity"."sellers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "material_enquiries_by_seller_idx" ON "orders"."material_enquiries" USING btree ("seller_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "material_enquiries_by_user_idx" ON "orders"."material_enquiries" USING btree ("user_id","created_at" DESC NULLS LAST);--> statement-breakpoint
ALTER TABLE "notifications"."notifications" ADD CONSTRAINT "notifications_kind_check" CHECK (kind in ('service_update', 'order_confirmed', 'order_received', 'order_dispatched', 'order_delivered', 'order_delivered_seller', 'seller_application_approved', 'seller_application_rejected', 'seller_application_more_info', 'agent_application_approved', 'agent_application_rejected', 'agent_application_more_info', 'support_replied', 'listing_approved', 'listing_rejected', 'listing_paused', 'listing_restored', 'contact_revealed', 'enquiry_received', 'material_enquiry_received', 'saved_search_match', 'project_reviewed', 'requirement_response', 'listing_expiring', 'listing_expired', 'listing_photo_removed', 'order_cancelled', 'order_refunded', 'order_refunded_seller', 'payout_account_changed', 'payment_unapplied'));