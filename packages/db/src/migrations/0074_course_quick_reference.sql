CREATE TABLE course_quick_reference (
  course_id uuid PRIMARY KEY REFERENCES course(id) ON DELETE CASCADE,
  draft jsonb NOT NULL,
  published jsonb
);
