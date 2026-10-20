CREATE TABLE "identity"."otp_attempts" (
	"phone" text PRIMARY KEY NOT NULL,
	"request_count" smallint DEFAULT 0 NOT NULL,
	"window_started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"locked_until" timestamp with time zone,
	"last_requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "otp_attempts_phone_check" CHECK ("identity"."otp_attempts"."phone" ~ '^+[1-9][0-9]{7,14}$'),
	CONSTRAINT "otp_attempts_request_count_check" CHECK ("identity"."otp_attempts"."request_count" >= 0)
);
--> statement-breakpoint
CREATE INDEX "otp_attempts_locked_idx" ON "identity"."otp_attempts" USING btree ("locked_until");