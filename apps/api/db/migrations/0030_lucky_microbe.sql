CREATE TABLE "identity"."agent_application_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"storage_key" text NOT NULL,
	"content_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"original_name" text NOT NULL,
	"uploaded_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "agent_application_documents_kind_check" CHECK ("identity"."agent_application_documents"."kind" in ('aadhaar','pan','address_proof')),
	CONSTRAINT "agent_application_documents_size_check" CHECK ("identity"."agent_application_documents"."size_bytes" between 1 and 8388608)
);
--> statement-breakpoint
ALTER TABLE "notifications"."notifications" DROP CONSTRAINT "notifications_kind_check";--> statement-breakpoint
ALTER TABLE "identity"."agent_application_documents" ADD CONSTRAINT "agent_application_documents_application_id_agent_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "identity"."agent_applications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "agent_application_documents_one_per_kind" ON "identity"."agent_application_documents" USING btree ("application_id","kind");--> statement-breakpoint
ALTER TABLE "notifications"."notifications" ADD CONSTRAINT "notifications_kind_check" CHECK (kind in ('order_confirmed', 'order_received', 'order_dispatched', 'order_delivered', 'order_delivered_seller', 'seller_application_approved', 'seller_application_rejected', 'seller_application_more_info', 'agent_application_approved', 'agent_application_rejected', 'agent_application_more_info', 'support_replied', 'listing_approved', 'listing_rejected', 'listing_paused', 'listing_restored'));