ALTER TABLE learning_path_assignment
  ADD COLUMN due_revision integer NOT NULL DEFAULT 0,
  ADD CONSTRAINT learning_path_assignment_due_revision_check CHECK (due_revision >= 0);
--> statement-breakpoint
CREATE TABLE learning_path_deadline_change (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id uuid NOT NULL REFERENCES learning_path_assignment(id) ON DELETE CASCADE,
  changed_by uuid REFERENCES profile(id) ON DELETE SET NULL,
  previous_due_date timestamptz,
  due_date timestamptz,
  reason varchar(300) NOT NULL,
  changed_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT learning_path_deadline_reason_check CHECK (btrim(reason) <> ''),
  CONSTRAINT learning_path_deadline_distinct_check CHECK (previous_due_date IS DISTINCT FROM due_date)
);
--> statement-breakpoint
CREATE INDEX learning_path_deadline_history_idx ON learning_path_deadline_change (assignment_id, changed_at DESC);
