CREATE TABLE skill_category (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  name text NOT NULL,
  "order" integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT skill_category_name_check CHECK (btrim(name) <> '')
);
--> statement-breakpoint
CREATE UNIQUE INDEX skill_category_org_name_unique ON skill_category (organization_id, lower(name));
--> statement-breakpoint
ALTER TABLE skill ADD COLUMN category_id uuid REFERENCES skill_category(id) ON DELETE SET NULL;
--> statement-breakpoint
INSERT INTO skill_category (organization_id, name, "order")
SELECT organization_id,
       min(btrim(category)),
       (row_number() OVER (PARTITION BY organization_id ORDER BY lower(btrim(category))) - 1)::integer
FROM skill
WHERE btrim(category) <> ''
GROUP BY organization_id, lower(btrim(category));
--> statement-breakpoint
UPDATE skill s
SET category_id = c.id
FROM skill_category c
WHERE c.organization_id = s.organization_id AND lower(c.name) = lower(btrim(s.category));
--> statement-breakpoint
ALTER TABLE skill DROP COLUMN category;
--> statement-breakpoint
CREATE INDEX skill_category_idx ON skill (category_id) WHERE category_id IS NOT NULL;
--> statement-breakpoint
CREATE TABLE skill_exercise (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  skill_id uuid NOT NULL REFERENCES skill(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  level integer NOT NULL DEFAULT 1,
  pass_percent integer NOT NULL DEFAULT 70,
  questions jsonb NOT NULL DEFAULT '[]'::jsonb,
  status varchar(10) NOT NULL DEFAULT 'DRAFT',
  created_by uuid REFERENCES profile(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT skill_exercise_title_check CHECK (btrim(title) <> ''),
  CONSTRAINT skill_exercise_level_check CHECK (level BETWEEN 1 AND 4),
  CONSTRAINT skill_exercise_pass_percent_check CHECK (pass_percent BETWEEN 0 AND 100),
  CONSTRAINT skill_exercise_status_check CHECK (status IN ('DRAFT','PUBLISHED','ARCHIVED'))
);
--> statement-breakpoint
CREATE INDEX skill_exercise_skill_idx ON skill_exercise (skill_id, status);
--> statement-breakpoint
CREATE TABLE skill_exercise_attempt (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  skill_exercise_id uuid NOT NULL REFERENCES skill_exercise(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES profile(id) ON DELETE CASCADE,
  answers jsonb NOT NULL DEFAULT '{}'::jsonb,
  feedback jsonb NOT NULL DEFAULT '{}'::jsonb,
  score integer,
  passed boolean,
  status varchar(10) NOT NULL DEFAULT 'GRADING',
  created_at timestamptz NOT NULL DEFAULT now(),
  graded_at timestamptz,
  CONSTRAINT skill_exercise_attempt_score_check CHECK (score IS NULL OR score BETWEEN 0 AND 100),
  CONSTRAINT skill_exercise_attempt_status_check CHECK (status IN ('GRADING','GRADED','FAILED'))
);
--> statement-breakpoint
CREATE INDEX skill_exercise_attempt_profile_idx ON skill_exercise_attempt (profile_id, skill_exercise_id, created_at);
--> statement-breakpoint
ALTER TABLE skill_rating
  DROP CONSTRAINT skill_rating_source_check,
  ADD CONSTRAINT skill_rating_source_check CHECK (source IN ('REVIEW','PRACTICE','MANAGER','EXERCISE','COURSE','SELF')),
  ADD COLUMN course_id uuid REFERENCES course(id) ON DELETE CASCADE,
  ADD COLUMN skill_exercise_attempt_id uuid REFERENCES skill_exercise_attempt(id) ON DELETE CASCADE;
--> statement-breakpoint
CREATE INDEX skill_rating_course_idx ON skill_rating (course_id) WHERE course_id IS NOT NULL;
--> statement-breakpoint
CREATE TABLE job_posting (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  job_role_id uuid NOT NULL REFERENCES job_role(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  department text NOT NULL DEFAULT '',
  location text NOT NULL DEFAULT '',
  employment_type varchar(12) NOT NULL DEFAULT 'FULL_TIME',
  openings integer NOT NULL DEFAULT 1,
  closes_at date,
  status varchar(10) NOT NULL DEFAULT 'DRAFT',
  published_at timestamptz,
  created_by uuid REFERENCES profile(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT job_posting_title_check CHECK (btrim(title) <> ''),
  CONSTRAINT job_posting_openings_check CHECK (openings >= 1),
  CONSTRAINT job_posting_employment_type_check CHECK (employment_type IN ('FULL_TIME','PART_TIME','CONTRACT','INTERNSHIP')),
  CONSTRAINT job_posting_status_check CHECK (status IN ('DRAFT','OPEN','CLOSED'))
);
--> statement-breakpoint
CREATE INDEX job_posting_org_idx ON job_posting (organization_id, status);
--> statement-breakpoint
CREATE TABLE job_application (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  posting_id uuid NOT NULL REFERENCES job_posting(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES profile(id) ON DELETE CASCADE,
  note text NOT NULL DEFAULT '',
  status varchar(10) NOT NULL DEFAULT 'SUBMITTED',
  reviewed_by uuid REFERENCES profile(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT job_application_status_check CHECK (status IN ('SUBMITTED','REVIEWING','ACCEPTED','REJECTED','WITHDRAWN'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX job_application_posting_profile_unique ON job_application (posting_id, profile_id);
--> statement-breakpoint
CREATE INDEX job_application_profile_idx ON job_application (profile_id);
