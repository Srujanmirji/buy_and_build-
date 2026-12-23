CREATE TABLE "estate"."requirement_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"requirement_id" uuid,
	"response_id" uuid,
	"reporter_user_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"note" text,
	"content" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	"resolved_by" uuid,
	"resolution" text,
	CONSTRAINT "requirement_reports_one_subject" CHECK (num_nonnulls("estate"."requirement_reports"."requirement_id", "estate"."requirement_reports"."response_id") = 1),
	CONSTRAINT "requirement_reports_reason_check" CHECK (reason in ('wrong_info', 'not_genuine', 'abusive')),
	CONSTRAINT "requirement_reports_note_check" CHECK (length("estate"."requirement_reports"."note") <= 500),
	CONSTRAINT "requirement_reports_resolution_check" CHECK ("estate"."requirement_reports"."resolution" in ('dismissed', 'actioned')),
	CONSTRAINT "requirement_reports_resolved_together" CHECK (("estate"."requirement_reports"."resolved_at" is null) = ("estate"."requirement_reports"."resolution" is null))
);
--> statement-breakpoint
CREATE TABLE "reveals"."lead_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reveal_id" uuid,
	"enquiry_id" uuid,
	"reporter_user_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	"resolved_by" uuid,
	"resolution" text,
	CONSTRAINT "lead_reports_one_subject" CHECK (num_nonnulls("reveals"."lead_reports"."reveal_id", "reveals"."lead_reports"."enquiry_id") = 1),
	CONSTRAINT "lead_reports_reason_check" CHECK (reason in ('wrong_info', 'not_genuine', 'abusive')),
	CONSTRAINT "lead_reports_note_check" CHECK (length("reveals"."lead_reports"."note") <= 500),
	CONSTRAINT "lead_reports_resolution_check" CHECK ("reveals"."lead_reports"."resolution" in ('dismissed', 'actioned')),
	CONSTRAINT "lead_reports_resolved_together" CHECK (("reveals"."lead_reports"."resolved_at" is null) = ("reveals"."lead_reports"."resolution" is null))
);
--> statement-breakpoint
ALTER TABLE "blocks"."user_blocks" DROP CONSTRAINT "user_blocks_pair";--> statement-breakpoint
ALTER TABLE "estate"."listing_reports" DROP CONSTRAINT "listing_reports_reason_check";--> statement-breakpoint
ALTER TABLE "blocks"."user_blocks" ADD COLUMN "place" text DEFAULT 'contact' NOT NULL;--> statement-breakpoint
ALTER TABLE "blocks"."user_blocks" ADD COLUMN "post_id" uuid;--> statement-breakpoint
ALTER TABLE "estate"."requirement_responses" ADD COLUMN "removed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "estate"."requirement_reports" ADD CONSTRAINT "requirement_reports_requirement_id_buyer_requirements_id_fk" FOREIGN KEY ("requirement_id") REFERENCES "estate"."buyer_requirements"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "estate"."requirement_reports" ADD CONSTRAINT "requirement_reports_response_id_requirement_responses_id_fk" FOREIGN KEY ("response_id") REFERENCES "estate"."requirement_responses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "estate"."requirement_reports" ADD CONSTRAINT "requirement_reports_reporter_user_id_users_id_fk" FOREIGN KEY ("reporter_user_id") REFERENCES "identity"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "estate"."requirement_reports" ADD CONSTRAINT "requirement_reports_resolved_by_users_id_fk" FOREIGN KEY ("resolved_by") REFERENCES "identity"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reveals"."lead_reports" ADD CONSTRAINT "lead_reports_reveal_id_contact_reveals_id_fk" FOREIGN KEY ("reveal_id") REFERENCES "reveals"."contact_reveals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reveals"."lead_reports" ADD CONSTRAINT "lead_reports_enquiry_id_enquiries_id_fk" FOREIGN KEY ("enquiry_id") REFERENCES "reveals"."enquiries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reveals"."lead_reports" ADD CONSTRAINT "lead_reports_reporter_user_id_users_id_fk" FOREIGN KEY ("reporter_user_id") REFERENCES "identity"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reveals"."lead_reports" ADD CONSTRAINT "lead_reports_resolved_by_users_id_fk" FOREIGN KEY ("resolved_by") REFERENCES "identity"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "requirement_reports_one_open_per_person_requirement_idx" ON "estate"."requirement_reports" USING btree ("requirement_id","reporter_user_id") WHERE "estate"."requirement_reports"."resolved_at" is null and "estate"."requirement_reports"."requirement_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "requirement_reports_one_open_per_person_response_idx" ON "estate"."requirement_reports" USING btree ("response_id","reporter_user_id") WHERE "estate"."requirement_reports"."resolved_at" is null and "estate"."requirement_reports"."response_id" is not null;--> statement-breakpoint
CREATE INDEX "requirement_reports_open_idx" ON "estate"."requirement_reports" USING btree ("created_at") WHERE "estate"."requirement_reports"."resolved_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "lead_reports_one_open_per_person_reveal_idx" ON "reveals"."lead_reports" USING btree ("reveal_id","reporter_user_id") WHERE "reveals"."lead_reports"."resolved_at" is null and "reveals"."lead_reports"."reveal_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "lead_reports_one_open_per_person_enquiry_idx" ON "reveals"."lead_reports" USING btree ("enquiry_id","reporter_user_id") WHERE "reveals"."lead_reports"."resolved_at" is null and "reveals"."lead_reports"."enquiry_id" is not null;--> statement-breakpoint
CREATE INDEX "lead_reports_open_idx" ON "reveals"."lead_reports" USING btree ("created_at") WHERE "reveals"."lead_reports"."resolved_at" is null;--> statement-breakpoint
ALTER TABLE "blocks"."user_blocks" ADD CONSTRAINT "user_blocks_pair_place" UNIQUE("blocker_user_id","blocked_user_id","place");--> statement-breakpoint
ALTER TABLE "blocks"."user_blocks" ADD CONSTRAINT "user_blocks_place_check" CHECK ("blocks"."user_blocks"."place" in ('contact', 'board', 'board_phone', 'response'));--> statement-breakpoint
ALTER TABLE "estate"."listing_reports" ADD CONSTRAINT "listing_reports_reason_check" CHECK (reason in ('listed_by_broker', 'sold_or_rented', 'wrong_info', 'not_genuine', 'abusive'));