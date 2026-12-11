CREATE TABLE "estate"."buyer_requirements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"intent" text NOT NULL,
	"property_types" text[] NOT NULL,
	"city" text NOT NULL,
	"localities" text[] DEFAULT '{}'::text[] NOT NULL,
	"budget_min_paise" bigint,
	"budget_max_paise" bigint,
	"area_min_sqft" integer,
	"area_max_sqft" integer,
	"bedrooms" smallint[] DEFAULT '{}'::smallint[] NOT NULL,
	"furnishing" text[] DEFAULT '{}'::text[] NOT NULL,
	"possession" text,
	"contact_preference" text NOT NULL,
	"note" text,
	"removed_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "buyer_requirements_status_check" CHECK ("estate"."buyer_requirements"."status" in ('open', 'closed', 'removed')),
	CONSTRAINT "buyer_requirements_intent_check" CHECK ("estate"."buyer_requirements"."intent" in ('buy', 'rent')),
	CONSTRAINT "buyer_requirements_property_types_check" CHECK (cardinality("estate"."buyer_requirements"."property_types") between 1 and 10 and "estate"."buyer_requirements"."property_types" <@ array['apartment', 'villa', 'plot', 'commercial_office', 'commercial_shop', 'warehouse', 'industrial', 'agricultural', 'builder_floor', 'serviced_apartment', 'farmhouse', 'other_residential', 'hospitality', 'other_commercial', 'pg', 'independent_house', 'duplex', 'penthouse']::text[]),
	CONSTRAINT "buyer_requirements_city_check" CHECK (char_length("estate"."buyer_requirements"."city") between 1 and 120),
	CONSTRAINT "buyer_requirements_localities_check" CHECK (cardinality("estate"."buyer_requirements"."localities") <= 10),
	CONSTRAINT "buyer_requirements_budget_check" CHECK ("estate"."buyer_requirements"."budget_min_paise" >= 0 and "estate"."buyer_requirements"."budget_max_paise" >= 0 and "estate"."buyer_requirements"."budget_min_paise" <= "estate"."buyer_requirements"."budget_max_paise"),
	CONSTRAINT "buyer_requirements_area_check" CHECK ("estate"."buyer_requirements"."area_min_sqft" >= 1 and "estate"."buyer_requirements"."area_max_sqft" >= 1 and "estate"."buyer_requirements"."area_min_sqft" <= "estate"."buyer_requirements"."area_max_sqft"),
	CONSTRAINT "buyer_requirements_bedrooms_check" CHECK ("estate"."buyer_requirements"."bedrooms" <@ array[0, 1, 2, 3, 4]::smallint[]),
	CONSTRAINT "buyer_requirements_furnishing_check" CHECK ("estate"."buyer_requirements"."furnishing" <@ array['unfurnished', 'semi_furnished', 'fully_furnished']::text[]),
	CONSTRAINT "buyer_requirements_possession_check" CHECK ("estate"."buyer_requirements"."possession" is null or ("estate"."buyer_requirements"."intent" = 'buy' and "estate"."buyer_requirements"."possession" in ('ready', 'under_construction'))),
	CONSTRAINT "buyer_requirements_contact_preference_check" CHECK ("estate"."buyer_requirements"."contact_preference" in ('share_phone', 'in_app')),
	CONSTRAINT "buyer_requirements_note_check" CHECK (char_length("estate"."buyer_requirements"."note") <= 1000)
);
--> statement-breakpoint
CREATE TABLE "estate"."requirement_responses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"requirement_id" uuid NOT NULL,
	"responder_user_id" uuid NOT NULL,
	"listing_id" uuid,
	"message" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "requirement_responses_message_check" CHECK (char_length("estate"."requirement_responses"."message") between 1 and 1000)
);
--> statement-breakpoint
ALTER TABLE "notifications"."notifications" DROP CONSTRAINT "notifications_kind_check";--> statement-breakpoint
ALTER TABLE "estate"."buyer_requirements" ADD CONSTRAINT "buyer_requirements_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "estate"."requirement_responses" ADD CONSTRAINT "requirement_responses_requirement_id_buyer_requirements_id_fk" FOREIGN KEY ("requirement_id") REFERENCES "estate"."buyer_requirements"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "estate"."requirement_responses" ADD CONSTRAINT "requirement_responses_responder_user_id_users_id_fk" FOREIGN KEY ("responder_user_id") REFERENCES "identity"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "estate"."requirement_responses" ADD CONSTRAINT "requirement_responses_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "estate"."listings"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "buyer_requirements_browse_idx" ON "estate"."buyer_requirements" USING btree ("status","city","updated_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "buyer_requirements_user_idx" ON "estate"."buyer_requirements" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "requirement_responses_once_idx" ON "estate"."requirement_responses" USING btree ("requirement_id","responder_user_id");--> statement-breakpoint
CREATE INDEX "requirement_responses_responder_idx" ON "estate"."requirement_responses" USING btree ("responder_user_id");--> statement-breakpoint
ALTER TABLE "notifications"."notifications" ADD CONSTRAINT "notifications_kind_check" CHECK (kind in ('service_update', 'order_confirmed', 'order_received', 'order_dispatched', 'order_delivered', 'order_delivered_seller', 'seller_application_approved', 'seller_application_rejected', 'seller_application_more_info', 'agent_application_approved', 'agent_application_rejected', 'agent_application_more_info', 'support_replied', 'listing_approved', 'listing_rejected', 'listing_paused', 'listing_restored', 'contact_revealed', 'enquiry_received', 'saved_search_match', 'project_reviewed', 'requirement_response'));