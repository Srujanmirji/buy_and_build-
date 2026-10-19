CREATE SCHEMA "reveals";
--> statement-breakpoint
CREATE TYPE "reveals"."reveal_subject" AS ENUM('listing', 'provider');--> statement-breakpoint
CREATE TABLE "reveals"."contact_reveals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"subject_type" "reveals"."reveal_subject" NOT NULL,
	"subject_code" text NOT NULL,
	"phone" text NOT NULL,
	"revealed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contact_reveals_once_per_subject" UNIQUE("user_id","subject_type","subject_code"),
	CONSTRAINT "contact_reveals_phone_check" CHECK ("reveals"."contact_reveals"."phone" ~ '^\+[1-9][0-9]{7,14}$')
);
--> statement-breakpoint
ALTER TABLE "reveals"."contact_reveals" ADD CONSTRAINT "contact_reveals_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "contact_reveals_by_user_idx" ON "reveals"."contact_reveals" USING btree ("user_id","revealed_at" DESC NULLS LAST);