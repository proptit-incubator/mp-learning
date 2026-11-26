CREATE TABLE lesson_bookmark (
  organization_id uuid NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES profile(id) ON DELETE CASCADE,
  lesson_id uuid NOT NULL REFERENCES lesson(id) ON DELETE CASCADE,
  saved_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT lesson_bookmark_pk PRIMARY KEY (organization_id, profile_id, lesson_id)
);
--> statement-breakpoint
CREATE INDEX lesson_bookmark_lesson_idx ON lesson_bookmark (lesson_id);
