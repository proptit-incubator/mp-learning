CREATE TABLE course_library_save (
  organization_id uuid NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES profile(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES course(id) ON DELETE CASCADE,
  saved_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT course_library_save_pk PRIMARY KEY (organization_id, profile_id, course_id)
);
--> statement-breakpoint
CREATE INDEX course_library_save_course_idx ON course_library_save (course_id);
