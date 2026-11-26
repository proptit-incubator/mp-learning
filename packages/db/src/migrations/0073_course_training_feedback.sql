CREATE TABLE course_training_feedback (
  completion_id uuid PRIMARY KEY REFERENCES course_completion_record(id) ON DELETE CASCADE,
  usefulness integer NOT NULL,
  confidence integer NOT NULL,
  CONSTRAINT course_training_feedback_usefulness_check CHECK (usefulness BETWEEN 1 AND 5),
  CONSTRAINT course_training_feedback_confidence_check CHECK (confidence BETWEEN 1 AND 5)
);
