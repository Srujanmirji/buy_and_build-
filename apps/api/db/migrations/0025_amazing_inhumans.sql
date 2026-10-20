CREATE SCHEMA "notifications";
--> statement-breakpoint
CREATE TABLE "notifications"."devices" (
	"token" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"platform" text NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "devices_platform_check" CHECK ("notifications"."devices"."platform" in ('android', 'ios')),
	CONSTRAINT "devices_token_check" CHECK ("notifications"."devices"."token" ~ '^ExponentPushToken\[.+\]$')
);
--> statement-breakpoint
CREATE TABLE "notifications"."notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"link" text,
	"dedupe_key" text,
	"read_at" timestamp with time zone,
	"push_status" text DEFAULT 'pending' NOT NULL,
	"push_attempts" smallint DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "notifications_dedupe_key_unique" UNIQUE("dedupe_key"),
	CONSTRAINT "notifications_kind_check" CHECK (kind in ('order_confirmed', 'order_received', 'order_dispatched', 'order_delivered', 'order_delivered_seller', 'seller_application_approved', 'seller_application_rejected', 'seller_application_more_info', 'support_replied', 'listing_approved', 'listing_rejected')),
	CONSTRAINT "notifications_title_check" CHECK (length(btrim("notifications"."notifications"."title")) between 1 and 80),
	CONSTRAINT "notifications_body_check" CHECK (length("notifications"."notifications"."body") between 1 and 240),
	CONSTRAINT "notifications_link_check" CHECK ("notifications"."notifications"."link" is null or "notifications"."notifications"."link" ~ '^/[A-Za-z0-9/_-]*$'),
	CONSTRAINT "notifications_push_status_check" CHECK ("notifications"."notifications"."push_status" in ('pending', 'sending', 'sent', 'no_device', 'failed')),
	CONSTRAINT "notifications_push_attempts_check" CHECK ("notifications"."notifications"."push_attempts" between 0 and 10)
);
--> statement-breakpoint
ALTER TABLE "notifications"."devices" ADD CONSTRAINT "devices_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications"."notifications" ADD CONSTRAINT "notifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "devices_user_idx" ON "notifications"."devices" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "notifications_inbox_idx" ON "notifications"."notifications" USING btree ("user_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "notifications_unread_idx" ON "notifications"."notifications" USING btree ("user_id") WHERE "notifications"."notifications"."read_at" is null;--> statement-breakpoint
CREATE INDEX "notifications_push_pending_idx" ON "notifications"."notifications" USING btree ("created_at") WHERE "notifications"."notifications"."push_status" in ('pending', 'sending');