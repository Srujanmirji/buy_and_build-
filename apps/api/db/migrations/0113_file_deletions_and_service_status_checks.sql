-- destructive-ok: deletes and rewrites nothing, so it needs no backup of its own; two orders with one gateway order would stop it before anything changed
-- rollback-ok: the previous version writes only the listed statuses, and gives every payment attempt a gateway order id of its own; it reads none of the rest
-- previous-test-breaks: a customer can send ten service requests a day, counting ones since closed
-- That test sets a request to 'cancelled' by hand, which the released code never does: it closes one as 'withdrawn'.
-- The four CHECKs are NOT VALID, so they hold for every new or changed row without reading the
-- whole table under a blocking lock.
-- A later release checks the old rows: ALTER TABLE ... VALIDATE CONSTRAINT ... (docs/engineering/migrations.md).
CREATE SCHEMA "files";
--> statement-breakpoint
CREATE TABLE "files"."file_deletions" (
	"storage_key" text PRIMARY KEY NOT NULL,
	"queued_at" timestamp with time zone DEFAULT now() NOT NULL,
	"tried_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "orders_by_gateway_order_idx" ON "orders"."orders" USING btree ("gateway_order_id") WHERE "orders"."orders"."gateway_order_id" is not null;--> statement-breakpoint
CREATE INDEX "service_recipient_provider" ON "trades"."request_recipients" USING btree ("provider_id");--> statement-breakpoint
ALTER TABLE "trades"."service_jobs" ADD CONSTRAINT "service_job_status_check" CHECK ("trades"."service_jobs"."status" in ('requested','accepted','scheduled','on_the_way','arrived','in_progress','site_visit','planning','milestone_work','milestone_review','milestone_approved','inspection','awaiting_approval','repairing','testing','completion_pending','completed','cancelled','rejected','disputed')) NOT VALID;--> statement-breakpoint
ALTER TABLE "trades"."service_jobs" ADD CONSTRAINT "service_job_payment_status_check" CHECK ("trades"."service_jobs"."payment_status" in ('pay_provider_directly','customer_reported','provider_acknowledged')) NOT VALID;--> statement-breakpoint
ALTER TABLE "trades"."service_quotes" ADD CONSTRAINT "service_quote_status_check" CHECK ("trades"."service_quotes"."status" in ('offered','superseded','accepted','declined','withdrawn')) NOT VALID;--> statement-breakpoint
ALTER TABLE "trades"."service_requests" ADD CONSTRAINT "service_request_status_check" CHECK ("trades"."service_requests"."status" in ('open','accepted','withdrawn')) NOT VALID;