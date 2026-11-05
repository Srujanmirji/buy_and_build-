CREATE TABLE "identity"."identity_verifications" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"provider" text DEFAULT 'digilocker' NOT NULL,
	"verified_name" text NOT NULL,
	"aadhaar_last4" text NOT NULL,
	"pan_confirmed" boolean DEFAULT false NOT NULL,
	"provider_reference" text NOT NULL,
	"verified_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "identity_verifications_aadhaar_last4_check" CHECK ("identity"."identity_verifications"."aadhaar_last4" ~ '^[0-9]{4}$'),
	CONSTRAINT "identity_verifications_provider_check" CHECK ("identity"."identity_verifications"."provider" in ('digilocker'))
);
--> statement-breakpoint
ALTER TABLE "identity"."identity_verifications" ADD CONSTRAINT "identity_verifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE cascade ON UPDATE no action;