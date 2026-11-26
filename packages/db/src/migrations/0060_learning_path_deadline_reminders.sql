ALTER TABLE learning_path
  ADD COLUMN deadline_reminders_enabled boolean NOT NULL DEFAULT false;
--> statement-breakpoint
CREATE INDEX learning_path_assignment_due_idx
  ON learning_path_assignment (due_date) WHERE due_date IS NOT NULL;
