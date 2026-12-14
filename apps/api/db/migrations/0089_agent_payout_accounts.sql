ALTER TABLE "notifications"."notifications" DROP CONSTRAINT "notifications_kind_check";--> statement-breakpoint
ALTER TABLE "referral"."agents" ADD COLUMN "payout_account_enc" text;--> statement-breakpoint
ALTER TABLE "referral"."agents" ADD COLUMN "payout_account_last4" text;--> statement-breakpoint
ALTER TABLE "referral"."agents" ADD COLUMN "payout_details_updated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "referral"."withdrawals" ADD COLUMN "payout_name" text;--> statement-breakpoint
ALTER TABLE "referral"."withdrawals" ADD COLUMN "payout_last4" text;--> statement-breakpoint
ALTER TABLE "referral"."withdrawals" ADD COLUMN "payout_ifsc" text;--> statement-breakpoint
ALTER TABLE "referral"."withdrawals" ADD COLUMN "payout_account_enc" text;--> statement-breakpoint
ALTER TABLE "referral"."withdrawals" ADD COLUMN "transfer_reference" text;--> statement-breakpoint
ALTER TABLE "notifications"."notifications" ADD CONSTRAINT "notifications_kind_check" CHECK (kind in ('service_update', 'order_confirmed', 'order_received', 'order_dispatched', 'order_delivered', 'order_delivered_seller', 'seller_application_approved', 'seller_application_rejected', 'seller_application_more_info', 'agent_application_approved', 'agent_application_rejected', 'agent_application_more_info', 'support_replied', 'listing_approved', 'listing_rejected', 'listing_paused', 'listing_restored', 'contact_revealed', 'enquiry_received', 'saved_search_match', 'project_reviewed', 'requirement_response', 'listing_expiring', 'listing_expired', 'listing_photo_removed', 'order_cancelled', 'order_refunded', 'order_refunded_seller', 'payout_account_changed', 'payment_unapplied'));--> statement-breakpoint
ALTER TABLE "referral"."agents" ADD CONSTRAINT "agents_payout_account_last4_check" CHECK ("referral"."agents"."payout_account_last4" ~ '^[0-9]{4}$');--> statement-breakpoint
ALTER TABLE "referral"."agents" ADD CONSTRAINT "agents_payout_details_whole_check" CHECK (("referral"."agents"."payout_account_enc" is null) = ("referral"."agents"."payout_account_last4" is null)
        and ("referral"."agents"."payout_account_enc" is null) = ("referral"."agents"."payout_account_name" is null)
        and ("referral"."agents"."payout_account_enc" is null) = ("referral"."agents"."payout_ifsc" is null));--> statement-breakpoint
ALTER TABLE "referral"."withdrawals" ADD CONSTRAINT "withdrawals_payout_account_cleared_check" CHECK ("referral"."withdrawals"."status" = 'requested' or "referral"."withdrawals"."payout_account_enc" is null);--> statement-breakpoint
ALTER TABLE "referral"."withdrawals" ADD CONSTRAINT "withdrawals_payout_last4_check" CHECK ("referral"."withdrawals"."payout_last4" ~ '^[0-9]{4}$');--> statement-breakpoint
ALTER TABLE "referral"."withdrawals" ADD CONSTRAINT "withdrawals_transfer_reference_check" CHECK (char_length("referral"."withdrawals"."transfer_reference") between 4 and 64);