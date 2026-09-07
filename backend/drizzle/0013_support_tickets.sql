CREATE SCHEMA "support";
--> statement-breakpoint
CREATE TYPE "support"."ticket_priority" AS ENUM('standard', 'urgent');--> statement-breakpoint
CREATE TYPE "support"."ticket_status" AS ENUM('open', 'answered', 'closed');--> statement-breakpoint
CREATE TABLE "support"."tickets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ticket_code" text NOT NULL,
	"user_id" uuid,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"phone" text,
	"category" text NOT NULL,
	"priority" "support"."ticket_priority" DEFAULT 'standard' NOT NULL,
	"message" text NOT NULL,
	"status" "support"."ticket_status" DEFAULT 'open' NOT NULL,
	"response_note" text,
	"responded_by" uuid,
	"responded_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tickets_ticket_code_unique" UNIQUE("ticket_code"),
	CONSTRAINT "tickets_email_check" CHECK ("support"."tickets"."email" = lower("support"."tickets"."email") and "support"."tickets"."email" like '%@%'),
	CONSTRAINT "tickets_name_check" CHECK (length(btrim("support"."tickets"."name")) between 1 and 120),
	CONSTRAINT "tickets_message_check" CHECK (length(btrim("support"."tickets"."message")) between 10 and 4000),
	CONSTRAINT "tickets_answered_has_note" CHECK ("support"."tickets"."status" <> 'answered' or "support"."tickets"."response_note" is not null)
);
--> statement-breakpoint
ALTER TABLE "support"."tickets" ADD CONSTRAINT "tickets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support"."tickets" ADD CONSTRAINT "tickets_responded_by_users_id_fk" FOREIGN KEY ("responded_by") REFERENCES "identity"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "tickets_queue_idx" ON "support"."tickets" USING btree ("status","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "tickets_by_user_idx" ON "support"."tickets" USING btree ("user_id","created_at" DESC NULLS LAST);