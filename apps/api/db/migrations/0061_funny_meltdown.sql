CREATE TABLE "catalogue"."product_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sku_id" uuid NOT NULL,
	"reporter_user_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	"resolved_by" uuid,
	"resolution" text,
	CONSTRAINT "product_reports_reason_check" CHECK (reason in ('wrong_info', 'not_genuine', 'abusive')),
	CONSTRAINT "product_reports_note_check" CHECK (length("catalogue"."product_reports"."note") <= 500),
	CONSTRAINT "product_reports_resolution_check" CHECK ("catalogue"."product_reports"."resolution" in ('dismissed', 'actioned')),
	CONSTRAINT "product_reports_resolved_together" CHECK (("catalogue"."product_reports"."resolved_at" is null) = ("catalogue"."product_reports"."resolution" is null))
);
--> statement-breakpoint
CREATE TABLE "trades"."provider_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider_id" uuid NOT NULL,
	"reporter_user_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	"resolved_by" uuid,
	"resolution" text,
	CONSTRAINT "provider_reports_reason_check" CHECK (reason in ('wrong_info', 'not_genuine', 'abusive')),
	CONSTRAINT "provider_reports_note_check" CHECK (length("trades"."provider_reports"."note") <= 500),
	CONSTRAINT "provider_reports_resolution_check" CHECK ("trades"."provider_reports"."resolution" in ('dismissed', 'actioned')),
	CONSTRAINT "provider_reports_resolved_together" CHECK (("trades"."provider_reports"."resolved_at" is null) = ("trades"."provider_reports"."resolution" is null))
);
--> statement-breakpoint
ALTER TABLE "catalogue"."product_reports" ADD CONSTRAINT "product_reports_sku_id_skus_id_fk" FOREIGN KEY ("sku_id") REFERENCES "catalogue"."skus"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalogue"."product_reports" ADD CONSTRAINT "product_reports_reporter_user_id_users_id_fk" FOREIGN KEY ("reporter_user_id") REFERENCES "identity"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalogue"."product_reports" ADD CONSTRAINT "product_reports_resolved_by_users_id_fk" FOREIGN KEY ("resolved_by") REFERENCES "identity"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trades"."provider_reports" ADD CONSTRAINT "provider_reports_provider_id_providers_id_fk" FOREIGN KEY ("provider_id") REFERENCES "trades"."providers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trades"."provider_reports" ADD CONSTRAINT "provider_reports_reporter_user_id_users_id_fk" FOREIGN KEY ("reporter_user_id") REFERENCES "identity"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trades"."provider_reports" ADD CONSTRAINT "provider_reports_resolved_by_users_id_fk" FOREIGN KEY ("resolved_by") REFERENCES "identity"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "product_reports_one_open_per_person_idx" ON "catalogue"."product_reports" USING btree ("sku_id","reporter_user_id") WHERE "catalogue"."product_reports"."resolved_at" is null;--> statement-breakpoint
CREATE INDEX "product_reports_open_idx" ON "catalogue"."product_reports" USING btree ("created_at") WHERE "catalogue"."product_reports"."resolved_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "provider_reports_one_open_per_person_idx" ON "trades"."provider_reports" USING btree ("provider_id","reporter_user_id") WHERE "trades"."provider_reports"."resolved_at" is null;--> statement-breakpoint
CREATE INDEX "provider_reports_open_idx" ON "trades"."provider_reports" USING btree ("created_at") WHERE "trades"."provider_reports"."resolved_at" is null;