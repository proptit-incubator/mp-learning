CREATE TABLE course_application_feedback (
  completion_id uuid PRIMARY KEY REFERENCES course_completion_record(id) ON DELETE CASCADE,
  frequency integer NOT NULL,
  answered_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT course_application_feedback_frequency_check CHECK (frequency BETWEEN 0 AND 5)
);
