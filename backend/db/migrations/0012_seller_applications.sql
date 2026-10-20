CREATE TABLE "identity"."seller_applications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"reference_number" text NOT NULL,
	"status" "identity"."application_status" DEFAULT 'draft' NOT NULL,
	"seller_types" text[] DEFAULT '{}'::text[] NOT NULL,
	"business_name" text,
	"business_type" text,
	"gstin" text,
	"primary_city" text,
	"aadhaar_last4" text,
	"pan_number" text,
	"bank_account_last4" text,
	"ifsc_code" text,
	"account_holder_name" text,
	"wizard_data" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"reviewer_feedback" text,
	"reviewed_by" uuid,
	"submitted_at" timestamp with time zone,
	"reviewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "seller_applications_user_id_unique" UNIQUE("user_id"),
	CONSTRAINT "seller_applications_reference_number_unique" UNIQUE("reference_number"),
	CONSTRAINT "seller_applications_aadhaar_last4_check" CHECK ("identity"."seller_applications"."aadhaar_last4" ~ '^[0-9]{4}$'),
	CONSTRAINT "seller_applications_pan_number_check" CHECK ("identity"."seller_applications"."pan_number" ~ '^[A-Z]{5}[0-9]{4}[A-Z]$'),
	CONSTRAINT "seller_applications_bank_account_last4_check" CHECK ("identity"."seller_applications"."bank_account_last4" ~ '^[0-9]{4}$'),
	CONSTRAINT "seller_applications_ifsc_check" CHECK ("identity"."seller_applications"."ifsc_code" ~ '^[A-Z]{4}0[A-Z0-9]{6}$'),
	CONSTRAINT "seller_applications_gstin_check" CHECK (length("identity"."seller_applications"."gstin") = 15),
	CONSTRAINT "seller_applications_submitted_has_date" CHECK ("identity"."seller_applications"."status" = 'draft' or "identity"."seller_applications"."submitted_at" is not null)
);
--> statement-breakpoint
ALTER TABLE "identity"."seller_applications" ADD CONSTRAINT "seller_applications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."seller_applications" ADD CONSTRAINT "seller_applications_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "identity"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "seller_applications_status_idx" ON "identity"."seller_applications" USING btree ("status","submitted_at" DESC NULLS FIRST);