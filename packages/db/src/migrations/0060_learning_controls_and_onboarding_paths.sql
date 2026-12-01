ALTER TABLE exercise
  ADD COLUMN shuffle_questions boolean NOT NULL DEFAULT false,
  ADD COLUMN shuffle_options boolean NOT NULL DEFAULT false;
--> statement-breakpoint
ALTER TABLE lesson
  ADD COLUMN practice_scenario_id uuid REFERENCES practice_scenario(id) ON DELETE SET NULL,
  ADD COLUMN practice_pass_score integer,
  ADD CONSTRAINT lesson_practice_pass_score_check CHECK (practice_pass_score IS NULL OR practice_pass_score BETWEEN 0 AND 100);
--> statement-breakpoint
CREATE INDEX lesson_practice_scenario_idx ON lesson (practice_scenario_id) WHERE practice_scenario_id IS NOT NULL;
--> statement-breakpoint
CREATE TABLE lesson_video_question (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lesson_id uuid NOT NULL REFERENCES lesson(id) ON DELETE CASCADE,
  asset_id text NOT NULL,
  at_seconds integer NOT NULL,
  prompt text NOT NULL,
  options jsonb NOT NULL DEFAULT '[]'::jsonb,
  explanation text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT lesson_video_question_at_check CHECK (at_seconds >= 0),
  CONSTRAINT lesson_video_question_prompt_check CHECK (btrim(prompt) <> '')
);
--> statement-breakpoint
CREATE INDEX lesson_video_question_lesson_idx ON lesson_video_question (lesson_id, asset_id, at_seconds);
--> statement-breakpoint
CREATE TABLE lesson_video_question_response (
  question_id uuid NOT NULL REFERENCES lesson_video_question(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES profile(id) ON DELETE CASCADE,
  attempts integer NOT NULL DEFAULT 0,
  passed_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (question_id, profile_id)
);
--> statement-breakpoint
CREATE TABLE onboarding_path (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  job_role_id uuid REFERENCES job_role(id) ON DELETE SET NULL,
  target_days integer,
  status varchar(10) NOT NULL DEFAULT 'DRAFT',
  created_by uuid REFERENCES profile(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT onboarding_path_title_check CHECK (btrim(title) <> ''),
  CONSTRAINT onboarding_path_status_check CHECK (status IN ('DRAFT','ACTIVE','ARCHIVED')),
  CONSTRAINT onboarding_path_target_days_check CHECK (target_days IS NULL OR target_days BETWEEN 1 AND 365)
);
--> statement-breakpoint
CREATE INDEX onboarding_path_org_idx ON onboarding_path (organization_id, status);
--> statement-breakpoint
CREATE TABLE onboarding_path_stage (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  path_id uuid NOT NULL REFERENCES onboarding_path(id) ON DELETE CASCADE,
  kind varchar(10) NOT NULL,
  title text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  position integer NOT NULL,
  CONSTRAINT onboarding_path_stage_kind_check CHECK (kind IN ('CULTURE','INDUSTRY','PROJECT'))
);
--> statement-breakpoint
CREATE INDEX onboarding_path_stage_path_idx ON onboarding_path_stage (path_id, position);
--> statement-breakpoint
CREATE TABLE onboarding_path_item (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  stage_id uuid NOT NULL REFERENCES onboarding_path_stage(id) ON DELETE CASCADE,
  kind varchar(10) NOT NULL,
  course_id uuid REFERENCES course(id) ON DELETE CASCADE,
  skill_id uuid REFERENCES skill(id) ON DELETE CASCADE,
  target_level integer,
  is_required boolean NOT NULL DEFAULT true,
  position integer NOT NULL,
  CONSTRAINT onboarding_path_item_kind_check CHECK (
    (kind = 'COURSE' AND course_id IS NOT NULL AND skill_id IS NULL AND target_level IS NULL)
    OR (kind = 'SKILL' AND skill_id IS NOT NULL AND course_id IS NULL AND target_level BETWEEN 1 AND 4)
  )
);
--> statement-breakpoint
CREATE INDEX onboarding_path_item_stage_idx ON onboarding_path_item (stage_id, position);
--> statement-breakpoint
CREATE INDEX onboarding_path_item_course_idx ON onboarding_path_item (course_id) WHERE course_id IS NOT NULL;
--> statement-breakpoint
CREATE TABLE onboarding_path_member (
  path_id uuid NOT NULL REFERENCES onboarding_path(id) ON DELETE CASCADE,
  employee_id uuid NOT NULL REFERENCES employee(id) ON DELETE CASCADE,
  assigned_by uuid REFERENCES profile(id) ON DELETE SET NULL,
  due_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (path_id, employee_id)
);
--> statement-breakpoint
CREATE INDEX onboarding_path_member_employee_idx ON onboarding_path_member (employee_id);
