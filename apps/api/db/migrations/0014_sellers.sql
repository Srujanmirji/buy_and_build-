CREATE TYPE "identity"."seller_status" AS ENUM('active', 'suspended');--> statement-breakpoint
CREATE TABLE "identity"."seller_pincodes" (
	"seller_id" uuid NOT NULL,
	"pincode" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "seller_pincodes_seller_id_pincode_pk" PRIMARY KEY("seller_id","pincode"),
	CONSTRAINT "seller_pincodes_pincode_check" CHECK ("identity"."seller_pincodes"."pincode" ~ '^[1-9][0-9]{5}$')
);
--> statement-breakpoint
CREATE TABLE "identity"."sellers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"application_id" uuid NOT NULL,
	"business_name" text NOT NULL,
	"gstin" text,
	"status" "identity"."seller_status" DEFAULT 'active' NOT NULL,
	"commission_bp" smallint,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sellers_user_id_unique" UNIQUE("user_id"),
	CONSTRAINT "sellers_commission_bp_check" CHECK ("identity"."sellers"."commission_bp" is null or "identity"."sellers"."commission_bp" between 0 and 10000),
	CONSTRAINT "sellers_gstin_check" CHECK ("identity"."sellers"."gstin" is null or length("identity"."sellers"."gstin") = 15)
);
--> statement-breakpoint
ALTER TABLE "identity"."seller_pincodes" ADD CONSTRAINT "seller_pincodes_seller_id_sellers_id_fk" FOREIGN KEY ("seller_id") REFERENCES "identity"."sellers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."sellers" ADD CONSTRAINT "sellers_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."sellers" ADD CONSTRAINT "sellers_application_id_seller_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "identity"."seller_applications"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "seller_pincodes_pincode_idx" ON "identity"."seller_pincodes" USING btree ("pincode");--> statement-breakpoint
CREATE INDEX "sellers_status_idx" ON "identity"."sellers" USING btree ("status");