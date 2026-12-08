ALTER TABLE "identity"."otp_attempts" ADD COLUMN "day_request_count" smallint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "identity"."otp_attempts" ADD COLUMN "day_started_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "identity"."otp_attempts" ADD COLUMN "failed_code_count" smallint DEFAULT 0 NOT NULL;