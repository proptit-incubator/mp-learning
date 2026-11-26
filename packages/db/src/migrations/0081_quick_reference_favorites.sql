CREATE TABLE quick_reference_favorite (
  organization_id uuid NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES profile(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES course_quick_reference(course_id) ON DELETE CASCADE,
  saved_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT quick_reference_favorite_pk PRIMARY KEY (organization_id, profile_id, course_id)
);
--> statement-breakpoint
CREATE INDEX quick_reference_favorite_course_idx ON quick_reference_favorite (course_id);
