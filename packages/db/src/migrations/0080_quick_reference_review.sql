ALTER TABLE course_quick_reference
  ADD COLUMN published_at timestamptz,
  ADD COLUMN reviewed_at timestamptz,
  ADD COLUMN review_due_date date,
  ADD COLUMN draft_review_due_date date,
  ADD COLUMN published_revision uuid;
