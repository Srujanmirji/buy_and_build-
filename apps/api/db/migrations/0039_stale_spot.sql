ALTER TABLE "trades"."service_jobs" ADD COLUMN "disputed_from" text;--> statement-breakpoint
CREATE FUNCTION trades.prevent_service_event_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Service job history is append-only'; END;
$$;
--> statement-breakpoint
CREATE TRIGGER service_events_immutable BEFORE UPDATE OR DELETE ON trades.service_events FOR EACH ROW EXECUTE FUNCTION trades.prevent_service_event_mutation();
