CREATE TABLE renewal_diagnostic_config (
  course_id uuid PRIMARY KEY REFERENCES course(id) ON DELETE CASCADE,
  revision uuid NOT NULL,
  config jsonb,
  updated_by uuid REFERENCES profile(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE renewal_diagnostic_result (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES course(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES profile(id) ON DELETE CASCADE,
  cycle_id uuid NOT NULL REFERENCES course_completion_record(id) ON DELETE CASCADE,
  revision uuid NOT NULL,
  recommendations jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT renewal_diagnostic_result_unique UNIQUE (cycle_id, revision)
);
