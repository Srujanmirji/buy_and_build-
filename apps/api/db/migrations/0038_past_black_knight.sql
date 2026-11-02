ALTER TABLE "identity"."agent_applications" ADD COLUMN "bnb_verified_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "identity"."agent_applications" ADD COLUMN "bnb_verified_by" uuid;--> statement-breakpoint
ALTER TABLE "identity"."agent_applications" ADD COLUMN "bnb_verified_reason" text;--> statement-breakpoint
ALTER TABLE "identity"."agent_applications" ADD CONSTRAINT "agent_applications_bnb_verified_by_users_id_fk" FOREIGN KEY ("bnb_verified_by") REFERENCES "identity"."users"("id") ON DELETE no action ON UPDATE no action;