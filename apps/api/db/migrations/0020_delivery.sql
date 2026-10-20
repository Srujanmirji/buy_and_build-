CREATE TYPE "orders"."delivery_confirmation" AS ENUM('otp', 'photo');--> statement-breakpoint
ALTER TYPE "identity"."user_role" ADD VALUE 'driver';--> statement-breakpoint
ALTER TABLE "orders"."orders" ADD COLUMN "driver_id" uuid;--> statement-breakpoint
ALTER TABLE "orders"."orders" ADD COLUMN "dispatched_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "orders"."orders" ADD COLUMN "delivered_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "orders"."orders" ADD COLUMN "delivery_code" text;--> statement-breakpoint
ALTER TABLE "orders"."orders" ADD COLUMN "delivery_confirmation" "orders"."delivery_confirmation";--> statement-breakpoint
ALTER TABLE "orders"."orders" ADD CONSTRAINT "orders_driver_id_users_id_fk" FOREIGN KEY ("driver_id") REFERENCES "identity"."users"("id") ON DELETE no action ON UPDATE no action;