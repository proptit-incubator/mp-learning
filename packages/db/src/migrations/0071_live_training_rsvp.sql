ALTER TABLE lesson ADD COLUMN session_revision uuid DEFAULT gen_random_uuid() NOT NULL;
--> statement-breakpoint
CREATE FUNCTION revise_live_training_session() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.lesson_at IS DISTINCT FROM OLD.lesson_at
    OR NEW.call_url IS DISTINCT FROM OLD.call_url
    OR coalesce(NEW.session_duration_minutes, 60) IS DISTINCT FROM coalesce(OLD.session_duration_minutes, 60) THEN
    NEW.session_revision := gen_random_uuid();
  ELSE
    NEW.session_revision := OLD.session_revision;
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER live_training_session_revision BEFORE UPDATE ON lesson
FOR EACH ROW EXECUTE FUNCTION revise_live_training_session();
--> statement-breakpoint
CREATE TABLE live_training_rsvp (
  lesson_id uuid NOT NULL REFERENCES lesson(id) ON DELETE CASCADE,
  employee_id uuid NOT NULL REFERENCES employee(id) ON DELETE CASCADE,
  starts_at timestamptz NOT NULL,
  revision uuid NOT NULL,
  response varchar(20) NOT NULL,
  PRIMARY KEY (lesson_id, employee_id),
  CONSTRAINT live_training_rsvp_response_check CHECK (response IN ('attending', 'unable'))
);
--> statement-breakpoint
CREATE INDEX live_training_rsvp_employee_idx ON live_training_rsvp(employee_id);
