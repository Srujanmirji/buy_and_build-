CREATE TABLE "identity"."seller_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"seller_id" uuid NOT NULL,
	"reporter_user_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	"resolved_by" uuid,
	"resolution" text,
	CONSTRAINT "seller_reports_reason_check" CHECK (reason in ('wrong_info', 'not_genuine', 'abusive')),
	CONSTRAINT "seller_reports_note_check" CHECK (length("identity"."seller_reports"."note") <= 500),
	CONSTRAINT "seller_reports_resolution_check" CHECK ("identity"."seller_reports"."resolution" in ('dismissed', 'actioned')),
	CONSTRAINT "seller_reports_resolved_together" CHECK (("identity"."seller_reports"."resolved_at" is null) = ("identity"."seller_reports"."resolution" is null))
);
--> statement-breakpoint
ALTER TABLE "identity"."seller_reports" ADD CONSTRAINT "seller_reports_seller_id_sellers_id_fk" FOREIGN KEY ("seller_id") REFERENCES "identity"."sellers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."seller_reports" ADD CONSTRAINT "seller_reports_reporter_user_id_users_id_fk" FOREIGN KEY ("reporter_user_id") REFERENCES "identity"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."seller_reports" ADD CONSTRAINT "seller_reports_resolved_by_users_id_fk" FOREIGN KEY ("resolved_by") REFERENCES "identity"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "seller_reports_one_open_per_person_idx" ON "identity"."seller_reports" USING btree ("seller_id","reporter_user_id") WHERE "identity"."seller_reports"."resolved_at" is null;--> statement-breakpoint
CREATE INDEX "seller_reports_open_idx" ON "identity"."seller_reports" USING btree ("created_at") WHERE "identity"."seller_reports"."resolved_at" is null;