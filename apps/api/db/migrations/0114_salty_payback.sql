-- destructive-ok: deletes and rewrites nothing, so it needs no backup of its own
-- rollback-ok: the previous version never fills idempotency_key, and empty keys never collide in the index
ALTER TABLE "trades"."service_requests" ADD COLUMN "idempotency_key" uuid;--> statement-breakpoint
CREATE UNIQUE INDEX "service_request_idempotency" ON "trades"."service_requests" USING btree ("customer_id","idempotency_key");