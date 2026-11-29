CREATE TABLE "reveals"."enquiries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"subject_type" "reveals"."reveal_subject" NOT NULL,
	"subject_code" text NOT NULL,
	"subject_name" text DEFAULT '' NOT NULL,
	"message" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"owner_status" "reveals"."lead_status" DEFAULT 'new' NOT NULL,
	"owner_note" text,
	CONSTRAINT "enquiries_once_per_subject" UNIQUE("user_id","subject_type","subject_code"),
	CONSTRAINT "enquiries_message_check" CHECK (char_length("reveals"."enquiries"."message") between 10 and 1000)
);
--> statement-breakpoint
ALTER TABLE "reveals"."enquiries" ADD CONSTRAINT "enquiries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "enquiries_by_user_idx" ON "reveals"."enquiries" USING btree ("user_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "enquiries_by_subject_idx" ON "reveals"."enquiries" USING btree ("subject_type","subject_code","created_at" DESC NULLS LAST);