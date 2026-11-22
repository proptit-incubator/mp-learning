ALTER TABLE practice_call ADD COLUMN passed boolean;
--> statement-breakpoint
CREATE TABLE practice_assignment (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organization(id),
  scenario_id uuid NOT NULL REFERENCES practice_scenario(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES profile(id),
  assigned_by uuid REFERENCES profile(id),
  note text NOT NULL DEFAULT '',
  due_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  completed_call_id uuid REFERENCES practice_call(id) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX practice_assignment_open_unique ON practice_assignment (scenario_id, profile_id) WHERE completed_at IS NULL;
--> statement-breakpoint
CREATE INDEX practice_assignment_profile_idx ON practice_assignment (organization_id, profile_id, completed_at);
