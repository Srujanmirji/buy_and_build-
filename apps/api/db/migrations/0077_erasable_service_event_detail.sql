-- Service job history stays append-only, with one exception: deleting an
-- account blanks the reasons that person typed (a cancel or dispute reason)
-- and changes nothing else on the row. Deletes are still refused.
CREATE OR REPLACE FUNCTION trades.prevent_service_event_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE'
    AND NEW.detail = ''
    AND (NEW.id, NEW.job_id, NEW.actor_id, NEW.action, NEW.created_at)
      IS NOT DISTINCT FROM (OLD.id, OLD.job_id, OLD.actor_id, OLD.action, OLD.created_at)
  THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'Service job history is append-only';
END;
$$;
