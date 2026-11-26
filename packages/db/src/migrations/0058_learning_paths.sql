CREATE TABLE learning_path (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organization(id),
  title varchar(160) NOT NULL,
  description text NOT NULL DEFAULT '',
  sequential boolean NOT NULL DEFAULT true,
  practice_scenario_id uuid REFERENCES practice_scenario(id),
  based_on_path_id uuid,
  archived_at timestamptz,
  evaluation_enabled boolean NOT NULL DEFAULT false,
  archived_by uuid REFERENCES profile(id) ON DELETE SET NULL,
  created_by uuid REFERENCES profile(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT learning_path_id_org_unique UNIQUE (id, organization_id),
  CONSTRAINT learning_path_based_on_org_fk FOREIGN KEY (based_on_path_id, organization_id) REFERENCES learning_path(id, organization_id),
  CONSTRAINT learning_path_title_check CHECK (btrim(title) <> '')
);
--> statement-breakpoint
CREATE INDEX learning_path_org_idx ON learning_path (organization_id, created_at);
--> statement-breakpoint
CREATE TABLE learning_path_course (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  path_id uuid NOT NULL REFERENCES learning_path(id) ON DELETE CASCADE,
  course_id uuid REFERENCES course(id) ON DELETE SET NULL,
  position integer NOT NULL,
  required boolean NOT NULL DEFAULT true,
  CONSTRAINT learning_path_course_unique UNIQUE (path_id, course_id),
  CONSTRAINT learning_path_course_position_unique UNIQUE (path_id, position),
  CONSTRAINT learning_path_course_position_check CHECK (position BETWEEN 1 AND 50)
);
--> statement-breakpoint
CREATE INDEX learning_path_course_course_idx ON learning_path_course (course_id);
--> statement-breakpoint
CREATE TABLE learning_path_role_rule (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  path_id uuid NOT NULL REFERENCES learning_path(id) ON DELETE CASCADE,
  job_role_id uuid REFERENCES job_role(id) ON DELETE SET NULL,
  enabled boolean NOT NULL DEFAULT true,
  due_days integer,
  created_by uuid REFERENCES profile(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES profile(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT learning_path_role_rule_unique UNIQUE (path_id, job_role_id),
  CONSTRAINT learning_path_role_rule_due_check CHECK (due_days BETWEEN 1 AND 365)
);
--> statement-breakpoint
CREATE INDEX learning_path_role_rule_role_idx ON learning_path_role_rule (job_role_id) WHERE enabled;
--> statement-breakpoint
CREATE TABLE learning_path_assignment (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  path_id uuid NOT NULL REFERENCES learning_path(id) ON DELETE CASCADE,
  employee_id uuid NOT NULL REFERENCES employee(id) ON DELETE CASCADE,
  assigned_by uuid REFERENCES profile(id) ON DELETE SET NULL,
  role_rule_id uuid REFERENCES learning_path_role_rule(id) ON DELETE SET NULL,
  due_date timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT learning_path_assignment_unique UNIQUE (path_id, employee_id)
);
--> statement-breakpoint
CREATE INDEX learning_path_assignment_employee_idx ON learning_path_assignment (employee_id, created_at);
--> statement-breakpoint
CREATE TABLE learning_path_qa_decision (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id uuid NOT NULL REFERENCES learning_path_assignment(id) ON DELETE CASCADE,
  call_id uuid NOT NULL REFERENCES practice_call(id),
  reviewer_id uuid REFERENCES profile(id) ON DELETE SET NULL,
  call_reviewed_at timestamptz NOT NULL,
  decision varchar(16) NOT NULL,
  note varchar(1000) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT learning_path_qa_attempt_unique UNIQUE (assignment_id, call_id),
  CONSTRAINT learning_path_qa_decision_check CHECK (decision IN ('approved', 'retry')),
  CONSTRAINT learning_path_qa_note_check CHECK (btrim(note) <> '')
);
--> statement-breakpoint
CREATE INDEX learning_path_qa_recent_idx ON learning_path_qa_decision (assignment_id, created_at DESC);
--> statement-breakpoint
CREATE TABLE learning_path_evaluation (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id uuid NOT NULL REFERENCES learning_path_assignment(id) ON DELETE CASCADE,
  cycle_key varchar(32) NOT NULL,
  phase varchar(16) NOT NULL,
  score integer NOT NULL,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT learning_path_evaluation_cycle_unique UNIQUE (assignment_id, cycle_key, phase),
  CONSTRAINT learning_path_evaluation_phase_check CHECK (phase IN ('after_learning', 'on_the_job')),
  CONSTRAINT learning_path_evaluation_score_check CHECK (score BETWEEN 1 AND 5)
);
--> statement-breakpoint
CREATE INDEX learning_path_evaluation_history_idx ON learning_path_evaluation (assignment_id, phase, submitted_at DESC);
