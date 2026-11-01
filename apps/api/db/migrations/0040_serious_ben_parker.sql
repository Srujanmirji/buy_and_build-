CREATE TABLE "trades"."service_job_meetings" (
	"job_id" uuid PRIMARY KEY NOT NULL,
	"meeting_url" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "trades"."service_job_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"job_id" uuid NOT NULL,
	"sender_id" uuid NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "trades"."professional_portfolio" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider_id" uuid NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"image_url" text DEFAULT '' NOT NULL,
	"category" text NOT NULL,
	"year" integer NOT NULL,
	"city" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "trades"."professional_profiles" (
	"provider_id" uuid PRIMARY KEY NOT NULL,
	"is_expert" boolean DEFAULT false NOT NULL,
	"headline" text NOT NULL,
	"expert_types" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"specializations" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"languages" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"consultation_modes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"credentials" text DEFAULT '' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "trades"."provider_enquiries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"phone" text NOT NULL,
	"email" text NOT NULL,
	"status" text DEFAULT 'new' NOT NULL,
	"review_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "trades"."service_job_meetings" ADD CONSTRAINT "service_job_meetings_job_id_service_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "trades"."service_jobs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trades"."service_job_messages" ADD CONSTRAINT "service_job_messages_job_id_service_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "trades"."service_jobs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trades"."service_job_messages" ADD CONSTRAINT "service_job_messages_sender_id_users_id_fk" FOREIGN KEY ("sender_id") REFERENCES "identity"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trades"."professional_portfolio" ADD CONSTRAINT "professional_portfolio_provider_id_providers_id_fk" FOREIGN KEY ("provider_id") REFERENCES "trades"."providers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trades"."professional_profiles" ADD CONSTRAINT "professional_profiles_provider_id_providers_id_fk" FOREIGN KEY ("provider_id") REFERENCES "trades"."providers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "service_job_messages_job" ON "trades"."service_job_messages" USING btree ("job_id","created_at");--> statement-breakpoint
CREATE INDEX "professional_portfolio_provider" ON "trades"."professional_portfolio" USING btree ("provider_id");--> statement-breakpoint
CREATE INDEX "provider_enquiry_created" ON "trades"."provider_enquiries" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "provider_enquiry_phone" ON "trades"."provider_enquiries" USING btree ("phone");
--> statement-breakpoint
INSERT INTO trades.service_categories(slug,name,group_name,is_active) VALUES ('hvac','HVAC technicians','Repairs',true),('marble_installers','Marble installation','Construction',true),('false_ceiling','False ceiling installation','Construction',true),('pop_installers','POP installation','Construction',true),('landscapers','Landscaping','Home',true),('roofing','Roofing contractors','Construction',true),('aluminium_fabrication','Aluminium fabrication','Construction',true),('elevators','Elevator technicians','Repairs',true),('expert_advisory','Expert advisory','Experts',true) ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO trades.service_definitions(id,category,name,mode,niche,description,is_active) VALUES ('hvac','hvac','HVAC technicians','quote','project','Discuss your requirements and compare provider quotes.',true),('marble_installers','marble_installers','Marble installation','quote','project','Discuss your requirements and compare provider quotes.',true),('false_ceiling','false_ceiling','False ceiling installation','quote','project','Discuss your requirements and compare provider quotes.',true),('pop_installers','pop_installers','POP installation','quote','project','Discuss your requirements and compare provider quotes.',true),('landscapers','landscapers','Landscaping','quote','project','Discuss your requirements and compare provider quotes.',true),('roofing','roofing','Roofing contractors','quote','project','Discuss your requirements and compare provider quotes.',true),('aluminium_fabrication','aluminium_fabrication','Aluminium fabrication','quote','project','Discuss your requirements and compare provider quotes.',true),('elevators','elevators','Elevator technicians','quote','project','Discuss your requirements and compare provider quotes.',true),('expert_civil_engineer','expert_advisory','Civil Engineer consultation','package','consultation','Book a consultation with an available civil engineer.',true),('expert_structural_engineer','expert_advisory','Structural Engineer consultation','package','consultation','Book a consultation with an available structural engineer.',true),('expert_architect','expert_advisory','Architect consultation','package','consultation','Book a consultation with an available architect.',true),('expert_interior_designer','expert_advisory','Interior Designer consultation','package','consultation','Book a consultation with an available interior designer.',true),('expert_project_manager','expert_advisory','Project Manager consultation','package','consultation','Book a consultation with an available project manager.',true),('expert_construction_consultant','expert_advisory','Construction Consultant consultation','package','consultation','Book a consultation with an available construction consultant.',true),('expert_quantity_surveyor','expert_advisory','Quantity Surveyor consultation','package','consultation','Book a consultation with an available quantity surveyor.',true),('expert_site_engineer','expert_advisory','Site Engineer consultation','package','consultation','Book a consultation with an available site engineer.',true),('expert_quality_control_engineer','expert_advisory','Quality Control (QC) Engineer consultation','package','consultation','Book a consultation with an available quality control (qc) engineer.',true),('expert_safety_officer','expert_advisory','Safety Officer (HSE Engineer) consultation','package','consultation','Book a consultation with an available safety officer (hse engineer).',true),('expert_building_inspector','expert_advisory','Building Inspector consultation','package','consultation','Book a consultation with an available building inspector.',true),('expert_electrical_engineer','expert_advisory','Electrical Engineer consultation','package','consultation','Book a consultation with an available electrical engineer.',true),('expert_plumbing_engineer','expert_advisory','Plumbing Engineer consultation','package','consultation','Book a consultation with an available plumbing engineer.',true),('expert_construction_auditor','expert_advisory','Construction Auditor consultation','package','consultation','Book a consultation with an available construction auditor.',true),('expert_building_consultant','expert_advisory','Building Consultant consultation','package','consultation','Book a consultation with an available building consultant.',true),('expert_valuation_engineer','expert_advisory','Valuation Engineer consultation','package','consultation','Book a consultation with an available valuation engineer.',true),('expert_contracts_manager','expert_advisory','Contracts Manager consultation','package','consultation','Book a consultation with an available contracts manager.',true),('expert_planning_engineer','expert_advisory','Planning Engineer consultation','package','consultation','Book a consultation with an available planning engineer.',true),('expert_fire_safety_consultant','expert_advisory','Fire Safety Consultant consultation','package','consultation','Book a consultation with an available fire safety consultant.',true),('expert_building_services_consultant','expert_advisory','Building Services Consultant consultation','package','consultation','Book a consultation with an available building services consultant.',true),('expert_vastu_shastra_consultant','expert_advisory','Vastu Shastra Consultant consultation','package','consultation','Book a consultation with an available vastu shastra consultant.',true) ON CONFLICT DO NOTHING;
