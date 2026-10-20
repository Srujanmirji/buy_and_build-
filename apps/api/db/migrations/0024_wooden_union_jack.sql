CREATE TABLE "identity"."seller_application_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"storage_key" text NOT NULL,
	"content_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"original_name" text NOT NULL,
	"uploaded_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "seller_application_documents_kind_check" CHECK ("identity"."seller_application_documents"."kind" in ('aadhaar','pan','address_proof','gst_certificate','business_proof','bank_proof')),
	CONSTRAINT "seller_application_documents_size_check" CHECK ("identity"."seller_application_documents"."size_bytes" between 1 and 8388608)
);
--> statement-breakpoint
ALTER TABLE "identity"."seller_application_documents" ADD CONSTRAINT "seller_application_documents_application_id_seller_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "identity"."seller_applications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "seller_application_documents_one_per_kind" ON "identity"."seller_application_documents" USING btree ("application_id","kind");