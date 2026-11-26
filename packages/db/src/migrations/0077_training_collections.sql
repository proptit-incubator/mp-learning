CREATE TABLE training_collection (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  title varchar(120) NOT NULL,
  description varchar(500) NOT NULL,
  published boolean NOT NULL DEFAULT false,
  revision integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES profile(id) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE INDEX training_collection_org_idx ON training_collection (organization_id, created_at);
--> statement-breakpoint
CREATE TABLE training_collection_course (
  collection_id uuid NOT NULL REFERENCES training_collection(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES course(id) ON DELETE CASCADE,
  position integer NOT NULL,
  CONSTRAINT training_collection_course_pk PRIMARY KEY (collection_id, course_id),
  CONSTRAINT training_collection_course_position_key UNIQUE (collection_id, position),
  CONSTRAINT training_collection_course_position_check CHECK (position BETWEEN 1 AND 12)
);
--> statement-breakpoint
CREATE INDEX training_collection_course_course_idx ON training_collection_course (course_id);
