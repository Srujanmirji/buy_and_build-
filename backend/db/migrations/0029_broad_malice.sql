CREATE TABLE "estate"."listing_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"listing_id" uuid NOT NULL,
	"reporter_user_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	"resolved_by" uuid,
	"resolution" text,
	CONSTRAINT "listing_reports_reason_check" CHECK (reason in ('listed_by_broker', 'sold_or_rented', 'wrong_info')),
	CONSTRAINT "listing_reports_note_check" CHECK (length("estate"."listing_reports"."note") <= 500),
	CONSTRAINT "listing_reports_resolution_check" CHECK ("estate"."listing_reports"."resolution" in ('dismissed', 'taken_down')),
	CONSTRAINT "listing_reports_resolved_together" CHECK (("estate"."listing_reports"."resolved_at" is null) = ("estate"."listing_reports"."resolution" is null))
);
--> statement-breakpoint
ALTER TABLE "notifications"."notifications" DROP CONSTRAINT "notifications_kind_check";--> statement-breakpoint
ALTER TABLE "estate"."listing_reports" ADD CONSTRAINT "listing_reports_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "estate"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "estate"."listing_reports" ADD CONSTRAINT "listing_reports_reporter_user_id_users_id_fk" FOREIGN KEY ("reporter_user_id") REFERENCES "identity"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "estate"."listing_reports" ADD CONSTRAINT "listing_reports_resolved_by_users_id_fk" FOREIGN KEY ("resolved_by") REFERENCES "identity"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "listing_reports_one_open_per_person_idx" ON "estate"."listing_reports" USING btree ("listing_id","reporter_user_id") WHERE "estate"."listing_reports"."resolved_at" is null;--> statement-breakpoint
CREATE INDEX "listing_reports_open_idx" ON "estate"."listing_reports" USING btree ("listing_id") WHERE "estate"."listing_reports"."resolved_at" is null;--> statement-breakpoint
ALTER TABLE "notifications"."notifications" ADD CONSTRAINT "notifications_kind_check" CHECK (kind in ('order_confirmed', 'order_received', 'order_dispatched', 'order_delivered', 'order_delivered_seller', 'seller_application_approved', 'seller_application_rejected', 'seller_application_more_info', 'support_replied', 'listing_approved', 'listing_rejected', 'listing_paused', 'listing_restored'));