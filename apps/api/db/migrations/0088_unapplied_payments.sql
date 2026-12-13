CREATE TYPE "orders"."unapplied_reason" AS ENUM('order_cancelled', 'earlier_attempt', 'amount_mismatch', 'second_payment');--> statement-breakpoint
CREATE TYPE "orders"."unapplied_status" AS ENUM('open', 'refunding', 'refunded', 'resolved');--> statement-breakpoint
CREATE TABLE "orders"."unapplied_payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"gateway_order_id" text NOT NULL,
	"gateway_payment_id" text NOT NULL,
	"order_id" uuid,
	"amount_paise" bigint NOT NULL,
	"reason" "orders"."unapplied_reason" NOT NULL,
	"status" "orders"."unapplied_status" DEFAULT 'open' NOT NULL,
	"refund_id" text,
	"refund_attempts" smallint DEFAULT 0 NOT NULL,
	"cf_refund_id" text,
	"refund_failure" text,
	"resolution_note" text,
	"handled_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"settled_at" timestamp with time zone,
	CONSTRAINT "unapplied_payments_amount_positive" CHECK ("orders"."unapplied_payments"."amount_paise" > 0),
	CONSTRAINT "unapplied_payments_refund_named" CHECK ("orders"."unapplied_payments"."status" not in ('refunding', 'refunded') or "orders"."unapplied_payments"."refund_id" is not null),
	CONSTRAINT "unapplied_payments_resolved_explained" CHECK ("orders"."unapplied_payments"."status" <> 'resolved'
        or ("orders"."unapplied_payments"."resolution_note" is not null and "orders"."unapplied_payments"."handled_by" is not null)),
	CONSTRAINT "unapplied_payments_settled_when_final" CHECK (("orders"."unapplied_payments"."status" in ('refunded', 'resolved')) = ("orders"."unapplied_payments"."settled_at" is not null))
);
--> statement-breakpoint
ALTER TABLE "notifications"."notifications" DROP CONSTRAINT "notifications_kind_check";--> statement-breakpoint
ALTER TABLE "orders"."unapplied_payments" ADD CONSTRAINT "unapplied_payments_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "orders"."orders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders"."unapplied_payments" ADD CONSTRAINT "unapplied_payments_handled_by_users_id_fk" FOREIGN KEY ("handled_by") REFERENCES "identity"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "unapplied_payments_payment_idx" ON "orders"."unapplied_payments" USING btree ("gateway_payment_id");--> statement-breakpoint
CREATE UNIQUE INDEX "unapplied_payments_refund_id_idx" ON "orders"."unapplied_payments" USING btree ("refund_id") WHERE "orders"."unapplied_payments"."refund_id" is not null;--> statement-breakpoint
CREATE INDEX "unapplied_payments_active_idx" ON "orders"."unapplied_payments" USING btree ("created_at") WHERE "orders"."unapplied_payments"."status" in ('open', 'refunding');--> statement-breakpoint
ALTER TABLE "notifications"."notifications" ADD CONSTRAINT "notifications_kind_check" CHECK (kind in ('service_update', 'order_confirmed', 'order_received', 'order_dispatched', 'order_delivered', 'order_delivered_seller', 'seller_application_approved', 'seller_application_rejected', 'seller_application_more_info', 'agent_application_approved', 'agent_application_rejected', 'agent_application_more_info', 'support_replied', 'listing_approved', 'listing_rejected', 'listing_paused', 'listing_restored', 'contact_revealed', 'enquiry_received', 'saved_search_match', 'project_reviewed', 'requirement_response', 'listing_expiring', 'listing_expired', 'listing_photo_removed', 'order_cancelled', 'order_refunded', 'order_refunded_seller', 'payment_unapplied'));