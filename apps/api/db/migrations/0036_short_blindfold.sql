CREATE TABLE "trades"."service_categories" (
	"slug" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"group_name" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "trades"."request_recipients" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"request_id" uuid NOT NULL,
	"provider_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "trades"."service_attachments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"request_id" uuid NOT NULL,
	"storage_key" text NOT NULL,
	"file_name" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "trades"."service_definitions" (
	"id" text PRIMARY KEY NOT NULL,
	"category" text NOT NULL,
	"name" text NOT NULL,
	"mode" text NOT NULL,
	"niche" text NOT NULL,
	"description" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "service_mode_check" CHECK ("trades"."service_definitions"."mode" in ('contact','quote','package'))
);
--> statement-breakpoint
CREATE TABLE "trades"."service_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"job_id" uuid NOT NULL,
	"actor_id" uuid NOT NULL,
	"action" text NOT NULL,
	"detail" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "trades"."service_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"customer_id" uuid NOT NULL,
	"provider_id" uuid NOT NULL,
	"service_id" text NOT NULL,
	"request_id" uuid,
	"quote_id" uuid,
	"slot_id" uuid,
	"quantity" integer DEFAULT 1 NOT NULL,
	"price_paise" integer NOT NULL,
	"scope" text NOT NULL,
	"address" text NOT NULL,
	"pincode" text NOT NULL,
	"niche" text NOT NULL,
	"status" text DEFAULT 'requested' NOT NULL,
	"arrival_code" text NOT NULL,
	"payment_status" text DEFAULT 'pay_provider_directly' NOT NULL,
	"pending_price_paise" integer,
	"pending_scope" text,
	"idempotency_key" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "service_job_money" CHECK ("trades"."service_jobs"."price_paise" > 0 and "trades"."service_jobs"."quantity" between 1 and 100)
);
--> statement-breakpoint
CREATE TABLE "trades"."service_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"request_id" uuid NOT NULL,
	"provider_id" uuid NOT NULL,
	"sender_id" uuid NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "trades"."service_offerings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider_id" uuid NOT NULL,
	"service_id" text NOT NULL,
	"title" text NOT NULL,
	"price_paise" integer NOT NULL,
	"unit" text NOT NULL,
	"inclusions" text NOT NULL,
	"pincodes" text[] NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "service_price_positive" CHECK ("trades"."service_offerings"."price_paise" > 0)
);
--> statement-breakpoint
CREATE TABLE "trades"."service_quotes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"request_id" uuid NOT NULL,
	"provider_id" uuid NOT NULL,
	"price_paise" integer NOT NULL,
	"scope" text NOT NULL,
	"exclusions" text NOT NULL,
	"materials" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"status" text DEFAULT 'offered' NOT NULL,
	CONSTRAINT "service_quote_price" CHECK ("trades"."service_quotes"."price_paise" > 0)
);
--> statement-breakpoint
CREATE TABLE "trades"."service_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"customer_id" uuid NOT NULL,
	"service_id" text NOT NULL,
	"brief" text NOT NULL,
	"pincode" text NOT NULL,
	"address" text NOT NULL,
	"preferred_date" text,
	"status" text DEFAULT 'open' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "trades"."service_reviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"job_id" uuid NOT NULL,
	"rating" integer NOT NULL,
	"body" text NOT NULL,
	CONSTRAINT "service_review_rating" CHECK ("trades"."service_reviews"."rating" between 1 and 5)
);
--> statement-breakpoint
CREATE TABLE "trades"."service_slots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"offering_id" uuid NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"capacity" integer DEFAULT 1 NOT NULL,
	"reserved" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "service_slot_capacity" CHECK ("trades"."service_slots"."capacity" between 1 and 50 and "trades"."service_slots"."reserved" between 0 and "trades"."service_slots"."capacity"),
	CONSTRAINT "service_slot_time" CHECK ("trades"."service_slots"."ends_at" > "trades"."service_slots"."starts_at")
);
--> statement-breakpoint
ALTER TABLE "trades"."providers" ALTER COLUMN "category" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "trades"."request_recipients" ADD CONSTRAINT "request_recipients_request_id_service_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "trades"."service_requests"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trades"."request_recipients" ADD CONSTRAINT "request_recipients_provider_id_providers_id_fk" FOREIGN KEY ("provider_id") REFERENCES "trades"."providers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trades"."service_attachments" ADD CONSTRAINT "service_attachments_request_id_service_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "trades"."service_requests"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trades"."service_definitions" ADD CONSTRAINT "service_definitions_category_service_categories_slug_fk" FOREIGN KEY ("category") REFERENCES "trades"."service_categories"("slug") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trades"."service_events" ADD CONSTRAINT "service_events_job_id_service_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "trades"."service_jobs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trades"."service_events" ADD CONSTRAINT "service_events_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "identity"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trades"."service_jobs" ADD CONSTRAINT "service_jobs_customer_id_users_id_fk" FOREIGN KEY ("customer_id") REFERENCES "identity"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trades"."service_jobs" ADD CONSTRAINT "service_jobs_provider_id_providers_id_fk" FOREIGN KEY ("provider_id") REFERENCES "trades"."providers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trades"."service_jobs" ADD CONSTRAINT "service_jobs_service_id_service_definitions_id_fk" FOREIGN KEY ("service_id") REFERENCES "trades"."service_definitions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trades"."service_jobs" ADD CONSTRAINT "service_jobs_request_id_service_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "trades"."service_requests"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trades"."service_jobs" ADD CONSTRAINT "service_jobs_quote_id_service_quotes_id_fk" FOREIGN KEY ("quote_id") REFERENCES "trades"."service_quotes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trades"."service_jobs" ADD CONSTRAINT "service_jobs_slot_id_service_slots_id_fk" FOREIGN KEY ("slot_id") REFERENCES "trades"."service_slots"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trades"."service_messages" ADD CONSTRAINT "service_messages_request_id_service_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "trades"."service_requests"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trades"."service_messages" ADD CONSTRAINT "service_messages_provider_id_providers_id_fk" FOREIGN KEY ("provider_id") REFERENCES "trades"."providers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trades"."service_messages" ADD CONSTRAINT "service_messages_sender_id_users_id_fk" FOREIGN KEY ("sender_id") REFERENCES "identity"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trades"."service_offerings" ADD CONSTRAINT "service_offerings_provider_id_providers_id_fk" FOREIGN KEY ("provider_id") REFERENCES "trades"."providers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trades"."service_offerings" ADD CONSTRAINT "service_offerings_service_id_service_definitions_id_fk" FOREIGN KEY ("service_id") REFERENCES "trades"."service_definitions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trades"."service_quotes" ADD CONSTRAINT "service_quotes_request_id_service_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "trades"."service_requests"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trades"."service_quotes" ADD CONSTRAINT "service_quotes_provider_id_providers_id_fk" FOREIGN KEY ("provider_id") REFERENCES "trades"."providers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trades"."service_requests" ADD CONSTRAINT "service_requests_customer_id_users_id_fk" FOREIGN KEY ("customer_id") REFERENCES "identity"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trades"."service_requests" ADD CONSTRAINT "service_requests_service_id_service_definitions_id_fk" FOREIGN KEY ("service_id") REFERENCES "trades"."service_definitions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trades"."service_reviews" ADD CONSTRAINT "service_reviews_job_id_service_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "trades"."service_jobs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trades"."service_slots" ADD CONSTRAINT "service_slots_offering_id_service_offerings_id_fk" FOREIGN KEY ("offering_id") REFERENCES "trades"."service_offerings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "service_recipient_unique" ON "trades"."request_recipients" USING btree ("request_id","provider_id");--> statement-breakpoint
CREATE INDEX "service_event_job" ON "trades"."service_events" USING btree ("job_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "service_job_request" ON "trades"."service_jobs" USING btree ("request_id");--> statement-breakpoint
CREATE UNIQUE INDEX "service_job_quote" ON "trades"."service_jobs" USING btree ("quote_id");--> statement-breakpoint
CREATE UNIQUE INDEX "service_job_idempotency" ON "trades"."service_jobs" USING btree ("customer_id","idempotency_key");--> statement-breakpoint
CREATE INDEX "service_job_provider" ON "trades"."service_jobs" USING btree ("provider_id");--> statement-breakpoint
CREATE INDEX "offering_provider_idx" ON "trades"."service_offerings" USING btree ("provider_id");--> statement-breakpoint
CREATE INDEX "service_quotes_request" ON "trades"."service_quotes" USING btree ("request_id");--> statement-breakpoint
CREATE INDEX "service_request_customer" ON "trades"."service_requests" USING btree ("customer_id");--> statement-breakpoint
CREATE UNIQUE INDEX "service_review_job" ON "trades"."service_reviews" USING btree ("job_id");--> statement-breakpoint
CREATE UNIQUE INDEX "service_slot_unique" ON "trades"."service_slots" USING btree ("offering_id","starts_at");--> statement-breakpoint
INSERT INTO trades.service_categories (slug,name,group_name,is_active) VALUES ('architects','Architecture & design','Construction',true),('contractors','Civil contracting','Construction',true),('excavation','Excavation','Construction',true),('fabrication','Metal fabrication','Construction',true),('masonry','Masonry','Construction',true),('carpenters','Carpentry','Construction',true),('painting','Painting','Construction',true),('interiors','Interior design','Construction',true),('flooring','Flooring & tiling','Construction',true),('doors_windows','Doors & windows','Construction',true),('waterproofing','Waterproofing','Construction',true),('solar','Solar installation','Construction',true),('cctv','Security & CCTV','Construction',true),('equipment_hire','Equipment hire','Construction',true),('transport','Site transport','Construction',true),('plumbers','Plumbing','Repairs',true),('electricians','Electrical work','Repairs',true),('appliance_repair','Appliance repair','Repairs',true),('cleaning','Home cleaning','Home',true),('pest_control','Pest control','Home',true),('gardening','Gardening','Home',true),('home_help','Maid & cooking help','Home',true),('moving','Packers & movers','Home',true),('beauty','Beauty at home','Other',true),('tutoring','Tutoring','Other',true),('vehicle_services','Vehicle services','Other',true),('events','Event services','Other',true),('diagnostics','Home diagnostics','Other',true) ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO trades.service_definitions (id,category,name,mode,niche,description,is_active) VALUES ('architects','architects','Architecture & design','contact','project','Discuss your architecture & design requirements with a local provider.',true),('contractors','contractors','Civil contracting','quote','project','Discuss your civil contracting requirements with a local provider.',true),('excavation','excavation','Excavation','quote','project','Discuss your excavation requirements with a local provider.',true),('fabrication','fabrication','Metal fabrication','quote','project','Discuss your metal fabrication requirements with a local provider.',true),('masonry','masonry','Masonry','quote','project','Discuss your masonry requirements with a local provider.',true),('carpenters','carpenters','Carpentry','quote','visit','Discuss your carpentry requirements with a local provider.',true),('painting','painting','Painting','quote','project','Discuss your painting requirements with a local provider.',true),('interiors','interiors','Interior design','quote','project','Discuss your interior design requirements with a local provider.',true),('flooring','flooring','Flooring & tiling','quote','project','Discuss your flooring & tiling requirements with a local provider.',true),('doors_windows','doors_windows','Doors & windows','quote','project','Discuss your doors & windows requirements with a local provider.',true),('waterproofing','waterproofing','Waterproofing','quote','project','Discuss your waterproofing requirements with a local provider.',true),('solar','solar','Solar installation','quote','project','Discuss your solar installation requirements with a local provider.',true),('cctv','cctv','Security & CCTV','quote','visit','Discuss your security & cctv requirements with a local provider.',true),('equipment_hire','equipment_hire','Equipment hire','quote','project','Discuss your equipment hire requirements with a local provider.',true),('transport','transport','Site transport','quote','project','Discuss your site transport requirements with a local provider.',true),('plumbers','plumbers','Plumbing','quote','repair','Discuss your plumbing requirements with a local provider.',true),('electricians','electricians','Electrical work','quote','repair','Discuss your electrical work requirements with a local provider.',true),('appliance_repair','appliance_repair','Appliance repair','package','repair','Discuss your appliance repair requirements with a local provider.',true),('cleaning','cleaning','Home cleaning','package','visit','Discuss your home cleaning requirements with a local provider.',true),('pest_control','pest_control','Pest control','package','visit','Discuss your pest control requirements with a local provider.',true),('gardening','gardening','Gardening','quote','visit','Discuss your gardening requirements with a local provider.',true),('home_help','home_help','Maid & cooking help','quote','recurring','Discuss your maid & cooking help requirements with a local provider.',true),('moving','moving','Packers & movers','quote','project','Discuss your packers & movers requirements with a local provider.',true),('beauty','beauty','Beauty at home','contact','visit','Discuss your beauty at home requirements with a local provider.',true),('tutoring','tutoring','Tutoring','contact','recurring','Discuss your tutoring requirements with a local provider.',true),('vehicle_services','vehicle_services','Vehicle services','contact','repair','Discuss your vehicle services requirements with a local provider.',true),('events','events','Event services','contact','project','Discuss your event services requirements with a local provider.',true),('diagnostics','diagnostics','Home diagnostics','contact','visit','Discuss your home diagnostics requirements with a local provider.',true),('repair_ac','appliance_repair','AC repair','package','repair','Select a provider inspection package. Repairs beyond the accepted scope need your approval.',true),('repair_fridge','appliance_repair','Refrigerator repair','package','repair','Select a provider inspection package. Repairs beyond the accepted scope need your approval.',true),('repair_washing_machine','appliance_repair','Washing machine repair','package','repair','Select a provider inspection package. Repairs beyond the accepted scope need your approval.',true),('repair_purifier','appliance_repair','Water purifier repair','package','repair','Select a provider inspection package. Repairs beyond the accepted scope need your approval.',true),('repair_tv','appliance_repair','TV repair','package','repair','Select a provider inspection package. Repairs beyond the accepted scope need your approval.',true),('repair_geyser','appliance_repair','Geyser repair','package','repair','Select a provider inspection package. Repairs beyond the accepted scope need your approval.',true),('repair_mixer','appliance_repair','Mixer repair','package','repair','Select a provider inspection package. Repairs beyond the accepted scope need your approval.',true),('repair_inverter','appliance_repair','Inverter / UPS repair','package','repair','Select a provider inspection package. Repairs beyond the accepted scope need your approval.',true),('repair_chimney','appliance_repair','Chimney repair','package','repair','Select a provider inspection package. Repairs beyond the accepted scope need your approval.',true),('repair_dishwasher','appliance_repair','Dishwasher repair','package','repair','Select a provider inspection package. Repairs beyond the accepted scope need your approval.',true),('repair_solar_heater','appliance_repair','Solar water heater repair','package','repair','Select a provider inspection package. Repairs beyond the accepted scope need your approval.',true),('clean_full_home','cleaning','Full home cleaning','package','visit','Choose the units to clean and a provider package with clearly stated inclusions.',true),('clean_kitchen','cleaning','Kitchen cleaning','package','visit','Choose the units to clean and a provider package with clearly stated inclusions.',true),('clean_bathroom','cleaning','Bathroom cleaning','package','visit','Choose the units to clean and a provider package with clearly stated inclusions.',true),('clean_sofa','cleaning','Sofa cleaning','package','visit','Choose the units to clean and a provider package with clearly stated inclusions.',true),('clean_tank','cleaning','Water tank cleaning','package','visit','Choose the units to clean and a provider package with clearly stated inclusions.',true) ON CONFLICT DO NOTHING;
--> statement-breakpoint
ALTER TABLE "trades"."providers" ADD CONSTRAINT "providers_category_service_categories_slug_fk" FOREIGN KEY ("category") REFERENCES "trades"."service_categories"("slug") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
DROP TYPE "trades"."service_category";