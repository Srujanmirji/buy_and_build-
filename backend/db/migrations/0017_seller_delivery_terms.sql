ALTER TABLE "catalogue"."offers" DROP CONSTRAINT "offers_delivery_fee_check";--> statement-breakpoint
ALTER TABLE "catalogue"."offers" DROP CONSTRAINT "offers_free_above_check";--> statement-breakpoint
ALTER TABLE "identity"."sellers" ADD COLUMN "delivery_fee_paise" bigint;--> statement-breakpoint
ALTER TABLE "identity"."sellers" ADD COLUMN "free_above_paise" bigint;--> statement-breakpoint
ALTER TABLE "catalogue"."offers" DROP COLUMN "delivery_fee_paise";--> statement-breakpoint
ALTER TABLE "catalogue"."offers" DROP COLUMN "free_above_paise";--> statement-breakpoint
ALTER TABLE "identity"."sellers" ADD CONSTRAINT "sellers_delivery_fee_check" CHECK ("identity"."sellers"."delivery_fee_paise" is null or "identity"."sellers"."delivery_fee_paise" >= 0);--> statement-breakpoint
ALTER TABLE "identity"."sellers" ADD CONSTRAINT "sellers_free_above_check" CHECK ("identity"."sellers"."free_above_paise" is null or "identity"."sellers"."free_above_paise" > 0);