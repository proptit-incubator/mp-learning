ALTER TABLE lesson ADD COLUMN session_confirmation_capacity integer;
--> statement-breakpoint
ALTER TABLE lesson ADD CONSTRAINT lesson_session_confirmation_capacity_check CHECK (session_confirmation_capacity BETWEEN 1 AND 500);
