ALTER TABLE "trades"."provider_verification_checks" ALTER COLUMN "reference" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "identity"."agent_applications" ADD COLUMN "pan_enc" text;--> statement-breakpoint
ALTER TABLE "identity"."agent_applications" ADD COLUMN "pan_last4" text;--> statement-breakpoint
ALTER TABLE "identity"."seller_applications" ADD COLUMN "pan_enc" text;--> statement-breakpoint
ALTER TABLE "identity"."seller_applications" ADD COLUMN "pan_last4" text;--> statement-breakpoint
ALTER TABLE "trades"."provider_verification_checks" ADD COLUMN "reference_enc" text;--> statement-breakpoint
ALTER TABLE "trades"."provider_verification_checks" ADD COLUMN "reference_last4" text;--> statement-breakpoint
ALTER TABLE "identity"."agent_applications" ADD CONSTRAINT "agent_applications_pan_last4_check" CHECK ("identity"."agent_applications"."pan_last4" ~ '^[0-9]{3}[A-Z]$');--> statement-breakpoint
ALTER TABLE "identity"."agent_applications" ADD CONSTRAINT "agent_applications_pan_sealed_whole_check" CHECK (("identity"."agent_applications"."pan_enc" is null) = ("identity"."agent_applications"."pan_last4" is null));--> statement-breakpoint
ALTER TABLE "identity"."seller_applications" ADD CONSTRAINT "seller_applications_pan_last4_check" CHECK ("identity"."seller_applications"."pan_last4" ~ '^[0-9]{3}[A-Z]$');--> statement-breakpoint
ALTER TABLE "identity"."seller_applications" ADD CONSTRAINT "seller_applications_pan_sealed_whole_check" CHECK (("identity"."seller_applications"."pan_enc" is null) = ("identity"."seller_applications"."pan_last4" is null));--> statement-breakpoint
ALTER TABLE "trades"."provider_verification_checks" ADD CONSTRAINT "provider_verification_checks_has_reference_check" CHECK ("trades"."provider_verification_checks"."reference" is not null or "trades"."provider_verification_checks"."reference_enc" is not null);--> statement-breakpoint
ALTER TABLE "trades"."provider_verification_checks" ADD CONSTRAINT "provider_verification_checks_reference_last4_check" CHECK ("trades"."provider_verification_checks"."reference_last4" ~ '^[0-9]{3}[A-Z]$');--> statement-breakpoint
ALTER TABLE "trades"."provider_verification_checks" ADD CONSTRAINT "provider_verification_checks_sealed_whole_check" CHECK (("trades"."provider_verification_checks"."reference_enc" is null) = ("trades"."provider_verification_checks"."reference_last4" is null));