-- destructive-ok: adds two nullable columns and two rules on them, and deletes and rewrites nothing
-- rollback-ok: the previous version neither reads nor writes the two columns, and empty ones pass both rules
-- The CHECKs are NOT VALID, so the table is not read again under its lock. The notification kind
-- is added once, in 0118: responses before notifications is the order a response takes them in.
ALTER TABLE "estate"."requirement_responses" ADD COLUMN "replied_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "estate"."requirement_responses" ADD COLUMN "reply_message" text;--> statement-breakpoint
ALTER TABLE "estate"."requirement_responses" ADD CONSTRAINT "requirement_responses_reply_check" CHECK (char_length("estate"."requirement_responses"."reply_message") between 1 and 500) NOT VALID;--> statement-breakpoint
ALTER TABLE "estate"."requirement_responses" ADD CONSTRAINT "requirement_responses_reply_dated_check" CHECK ("estate"."requirement_responses"."reply_message" is null or "estate"."requirement_responses"."replied_at" is not null) NOT VALID;