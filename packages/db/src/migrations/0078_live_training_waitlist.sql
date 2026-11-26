ALTER TABLE live_training_rsvp ADD COLUMN waiting_since timestamptz;
--> statement-breakpoint
ALTER TABLE live_training_rsvp DROP CONSTRAINT live_training_rsvp_response_check;
--> statement-breakpoint
ALTER TABLE live_training_rsvp ADD CONSTRAINT live_training_rsvp_response_check CHECK (response IN ('attending', 'unable', 'waiting'));
--> statement-breakpoint
ALTER TABLE live_training_rsvp ADD CONSTRAINT live_training_rsvp_waiting_since_check CHECK ((response = 'waiting') = (waiting_since IS NOT NULL));
--> statement-breakpoint
CREATE INDEX live_training_rsvp_waiting_idx ON live_training_rsvp(lesson_id, revision, starts_at, waiting_since, employee_id) WHERE response = 'waiting';
