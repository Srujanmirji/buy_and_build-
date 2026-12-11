CREATE TABLE "trades"."provider_verification_checks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"reference" text NOT NULL,
	"storage_key" text NOT NULL,
	"file_name" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"reviewer_note" text,
	"reviewed_by" uuid,
	"reviewed_at" timestamp with time zone,
	"uploaded_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "provider_verification_checks_kind_check" CHECK ("trades"."provider_verification_checks"."kind" in ('identity', 'gstin', 'trade_licence', 'coa')),
	CONSTRAINT "provider_verification_checks_status_check" CHECK ("trades"."provider_verification_checks"."status" in ('pending', 'approved', 'rejected')),
	CONSTRAINT "provider_verification_checks_reference_check" CHECK (length("trades"."provider_verification_checks"."reference") between 3 and 40),
	CONSTRAINT "provider_verification_checks_rejected_note_check" CHECK ("trades"."provider_verification_checks"."status" <> 'rejected' or coalesce(length("trades"."provider_verification_checks"."reviewer_note"), 0) >= 10)
);
--> statement-breakpoint
ALTER TABLE "trades"."provider_verification_checks" ADD CONSTRAINT "provider_verification_checks_provider_id_providers_id_fk" FOREIGN KEY ("provider_id") REFERENCES "trades"."providers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trades"."provider_verification_checks" ADD CONSTRAINT "provider_verification_checks_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "identity"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "provider_verification_checks_one_per_kind_idx" ON "trades"."provider_verification_checks" USING btree ("provider_id","kind");