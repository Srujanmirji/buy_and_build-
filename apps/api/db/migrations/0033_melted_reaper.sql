CREATE TABLE "estate"."shortlisted_listings" (
	"user_id" uuid NOT NULL,
	"listing_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "shortlisted_listings_pk" PRIMARY KEY("user_id","listing_id")
);
--> statement-breakpoint
ALTER TABLE "estate"."shortlisted_listings" ADD CONSTRAINT "shortlisted_listings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "estate"."shortlisted_listings" ADD CONSTRAINT "shortlisted_listings_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "estate"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "shortlisted_listings_by_user_idx" ON "estate"."shortlisted_listings" USING btree ("user_id","created_at" DESC NULLS LAST);