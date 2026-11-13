CREATE TABLE "trades"."provider_interests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"service" text NOT NULL,
	"area" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "provider_interests_service_check" CHECK (char_length("trades"."provider_interests"."service") between 2 and 80),
	CONSTRAINT "provider_interests_area_check" CHECK ("trades"."provider_interests"."area" is null or char_length("trades"."provider_interests"."area") between 2 and 80)
);
--> statement-breakpoint
ALTER TABLE "trades"."provider_interests" ADD CONSTRAINT "provider_interests_provider_id_providers_id_fk" FOREIGN KEY ("provider_id") REFERENCES "trades"."providers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trades"."provider_interests" ADD CONSTRAINT "provider_interests_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "provider_interests_provider_user_unique" ON "trades"."provider_interests" USING btree ("provider_id","user_id");--> statement-breakpoint
CREATE INDEX "provider_interests_provider_created_idx" ON "trades"."provider_interests" USING btree ("provider_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "provider_interests_user_created_idx" ON "trades"."provider_interests" USING btree ("user_id","created_at" DESC NULLS LAST);