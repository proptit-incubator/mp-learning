CREATE TABLE office_review_card (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES profile(id) ON DELETE CASCADE,
  question_id bigint NOT NULL REFERENCES question(id) ON DELETE CASCADE,
  box integer NOT NULL DEFAULT 0,
  due_day date NOT NULL,
  correct_count integer NOT NULL DEFAULT 0,
  wrong_count integer NOT NULL DEFAULT 0,
  last_reviewed_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT office_review_card_owner_question_key UNIQUE (organization_id, profile_id, question_id),
  CONSTRAINT office_review_card_box_check CHECK (box >= 0)
);
--> statement-breakpoint
CREATE INDEX office_review_card_due_idx ON office_review_card (organization_id, profile_id, due_day);
--> statement-breakpoint
CREATE TABLE office_review_session (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES profile(id) ON DELETE CASCADE,
  business_day date NOT NULL,
  question_ids jsonb NOT NULL,
  answers jsonb NOT NULL DEFAULT '{}'::jsonb,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT office_review_session_day_key UNIQUE (organization_id, profile_id, business_day)
);
