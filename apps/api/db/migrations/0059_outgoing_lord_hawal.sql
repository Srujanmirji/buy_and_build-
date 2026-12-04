CREATE SCHEMA "blocks";
--> statement-breakpoint
CREATE TABLE "blocks"."user_blocks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"blocker_user_id" uuid NOT NULL,
	"blocked_user_id" uuid NOT NULL,
	"label" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_blocks_pair" UNIQUE("blocker_user_id","blocked_user_id"),
	CONSTRAINT "user_blocks_label_check" CHECK (char_length("blocks"."user_blocks"."label") between 1 and 200),
	CONSTRAINT "user_blocks_not_self" CHECK ("blocks"."user_blocks"."blocker_user_id" <> "blocks"."user_blocks"."blocked_user_id")
);
--> statement-breakpoint
CREATE TABLE "estate"."page_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid,
	"builder_id" uuid,
	"reporter_user_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	"resolved_by" uuid,
	"resolution" text,
	CONSTRAINT "page_reports_one_subject" CHECK (num_nonnulls("estate"."page_reports"."project_id", "estate"."page_reports"."builder_id") = 1),
	CONSTRAINT "page_reports_reason_check" CHECK (reason in ('wrong_info', 'not_genuine', 'abusive')),
	CONSTRAINT "page_reports_note_check" CHECK (length("estate"."page_reports"."note") <= 500),
	CONSTRAINT "page_reports_resolution_check" CHECK ("estate"."page_reports"."resolution" in ('dismissed', 'actioned')),
	CONSTRAINT "page_reports_resolved_together" CHECK (("estate"."page_reports"."resolved_at" is null) = ("estate"."page_reports"."resolution" is null))
);
--> statement-breakpoint
ALTER TABLE "blocks"."user_blocks" ADD CONSTRAINT "user_blocks_blocker_user_id_users_id_fk" FOREIGN KEY ("blocker_user_id") REFERENCES "identity"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "blocks"."user_blocks" ADD CONSTRAINT "user_blocks_blocked_user_id_users_id_fk" FOREIGN KEY ("blocked_user_id") REFERENCES "identity"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "estate"."page_reports" ADD CONSTRAINT "page_reports_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "estate"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "estate"."page_reports" ADD CONSTRAINT "page_reports_builder_id_builders_id_fk" FOREIGN KEY ("builder_id") REFERENCES "estate"."builders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "estate"."page_reports" ADD CONSTRAINT "page_reports_reporter_user_id_users_id_fk" FOREIGN KEY ("reporter_user_id") REFERENCES "identity"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "estate"."page_reports" ADD CONSTRAINT "page_reports_resolved_by_users_id_fk" FOREIGN KEY ("resolved_by") REFERENCES "identity"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "user_blocks_blocked_idx" ON "blocks"."user_blocks" USING btree ("blocked_user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "page_reports_one_open_per_person_project_idx" ON "estate"."page_reports" USING btree ("project_id","reporter_user_id") WHERE "estate"."page_reports"."resolved_at" is null and "estate"."page_reports"."project_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "page_reports_one_open_per_person_builder_idx" ON "estate"."page_reports" USING btree ("builder_id","reporter_user_id") WHERE "estate"."page_reports"."resolved_at" is null and "estate"."page_reports"."builder_id" is not null;--> statement-breakpoint
CREATE INDEX "page_reports_open_idx" ON "estate"."page_reports" USING btree ("created_at") WHERE "estate"."page_reports"."resolved_at" is null;