CREATE TABLE "orders"."ordering_settings" (
	"id" boolean PRIMARY KEY DEFAULT true NOT NULL,
	"is_open" boolean DEFAULT false NOT NULL,
	"updated_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ordering_settings_id_check" CHECK ("orders"."ordering_settings"."id")
);
--> statement-breakpoint
ALTER TABLE "orders"."ordering_settings" ADD CONSTRAINT "ordering_settings_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "identity"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- One row, closed: buyers keep sending enquiries until the head admin opens ordering.
INSERT INTO "orders"."ordering_settings" ("id") VALUES (true) ON CONFLICT DO NOTHING;
