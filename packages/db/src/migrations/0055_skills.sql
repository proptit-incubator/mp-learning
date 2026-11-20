CREATE TABLE skill (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organization(id),
  name text NOT NULL,
  category text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  level_descriptors jsonb NOT NULL DEFAULT '[]'::jsonb,
  status varchar(10) NOT NULL DEFAULT 'ACTIVE',
  created_by uuid REFERENCES profile(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT skill_status_check CHECK (status IN ('ACTIVE','ARCHIVED')),
  CONSTRAINT skill_name_check CHECK (btrim(name) <> '')
);
--> statement-breakpoint
CREATE INDEX skill_org_idx ON skill (organization_id, status);
--> statement-breakpoint
CREATE UNIQUE INDEX skill_org_name_unique ON skill (organization_id, lower(name));
--> statement-breakpoint
CREATE TABLE job_role (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organization(id),
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT job_role_name_check CHECK (btrim(name) <> '')
);
--> statement-breakpoint
CREATE UNIQUE INDEX job_role_org_name_unique ON job_role (organization_id, lower(name));
--> statement-breakpoint
CREATE TABLE job_role_skill (
  job_role_id uuid NOT NULL REFERENCES job_role(id) ON DELETE CASCADE,
  skill_id uuid NOT NULL REFERENCES skill(id) ON DELETE CASCADE,
  target_level integer NOT NULL,
  is_core boolean NOT NULL DEFAULT true,
  PRIMARY KEY (job_role_id, skill_id),
  CONSTRAINT job_role_skill_level_check CHECK (target_level BETWEEN 1 AND 4)
);
--> statement-breakpoint
ALTER TABLE employee ADD COLUMN job_role_id uuid REFERENCES job_role(id) ON DELETE SET NULL;
--> statement-breakpoint
CREATE INDEX employee_job_role_idx ON employee (organization_id, job_role_id);
--> statement-breakpoint
CREATE TABLE course_skill (
  course_id uuid NOT NULL REFERENCES course(id) ON DELETE CASCADE,
  skill_id uuid NOT NULL REFERENCES skill(id) ON DELETE CASCADE,
  level integer NOT NULL,
  PRIMARY KEY (course_id, skill_id),
  CONSTRAINT course_skill_level_check CHECK (level BETWEEN 1 AND 4)
);
--> statement-breakpoint
CREATE INDEX course_skill_skill_idx ON course_skill (skill_id);
--> statement-breakpoint
CREATE TABLE practice_scenario_skill (
  scenario_id uuid NOT NULL REFERENCES practice_scenario(id) ON DELETE CASCADE,
  skill_id uuid NOT NULL REFERENCES skill(id) ON DELETE CASCADE,
  PRIMARY KEY (scenario_id, skill_id)
);
--> statement-breakpoint
CREATE INDEX practice_scenario_skill_skill_idx ON practice_scenario_skill (skill_id);
--> statement-breakpoint
CREATE TABLE skill_rating (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organization(id),
  profile_id uuid NOT NULL REFERENCES profile(id),
  skill_id uuid NOT NULL REFERENCES skill(id) ON DELETE CASCADE,
  level integer NOT NULL,
  source varchar(10) NOT NULL,
  rated_by uuid REFERENCES profile(id),
  practice_call_id uuid REFERENCES practice_call(id) ON DELETE CASCADE,
  comment text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT skill_rating_level_check CHECK (level BETWEEN 1 AND 4),
  CONSTRAINT skill_rating_source_check CHECK (source IN ('REVIEW','PRACTICE','MANAGER','SELF'))
);
--> statement-breakpoint
CREATE INDEX skill_rating_profile_idx ON skill_rating (organization_id, profile_id, skill_id, created_at);
--> statement-breakpoint
CREATE INDEX skill_rating_call_idx ON skill_rating (practice_call_id);
