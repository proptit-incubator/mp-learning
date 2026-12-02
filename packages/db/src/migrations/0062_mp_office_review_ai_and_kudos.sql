ALTER TABLE office_review_card ADD COLUMN item_key varchar(80);
--> statement-breakpoint
UPDATE office_review_card SET item_key = 'q:' || question_id;
--> statement-breakpoint
ALTER TABLE office_review_card ALTER COLUMN item_key SET NOT NULL;
--> statement-breakpoint
ALTER TABLE office_review_card ALTER COLUMN question_id DROP NOT NULL;
--> statement-breakpoint
ALTER TABLE office_review_card DROP CONSTRAINT office_review_card_owner_question_key;
--> statement-breakpoint
ALTER TABLE office_review_card ADD CONSTRAINT office_review_card_owner_item_key UNIQUE (organization_id, profile_id, item_key);
--> statement-breakpoint
UPDATE office_review_session SET
  question_ids = (SELECT coalesce(jsonb_agg('q:' || value), '[]'::jsonb) FROM jsonb_array_elements_text(question_ids)),
  answers = (SELECT coalesce(jsonb_object_agg('q:' || key, value), '{}'::jsonb) FROM jsonb_each(answers));
--> statement-breakpoint
ALTER TABLE office_review_session RENAME COLUMN question_ids TO item_keys;
--> statement-breakpoint
CREATE TABLE office_review_ai_set (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  lesson_id uuid NOT NULL REFERENCES lesson(id) ON DELETE CASCADE,
  status varchar(8) NOT NULL DEFAULT 'PENDING',
  questions jsonb NOT NULL DEFAULT '[]'::jsonb,
  model text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT office_review_ai_set_lesson_key UNIQUE (organization_id, lesson_id),
  CONSTRAINT office_review_ai_set_status_check CHECK (status IN ('PENDING','READY','EMPTY','FAILED'))
);
--> statement-breakpoint
ALTER TABLE office_profile ADD COLUMN share_activity boolean NOT NULL DEFAULT true;
--> statement-breakpoint
CREATE TABLE office_kudos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  item_key varchar(80) NOT NULL,
  from_profile_id uuid NOT NULL REFERENCES profile(id) ON DELETE CASCADE,
  to_profile_id uuid NOT NULL REFERENCES profile(id) ON DELETE CASCADE,
  emoji varchar(16) NOT NULL,
  is_seen boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT office_kudos_sender_item_key UNIQUE (organization_id, item_key, from_profile_id),
  CONSTRAINT office_kudos_not_self_check CHECK (from_profile_id <> to_profile_id)
);
--> statement-breakpoint
CREATE INDEX office_kudos_receiver_idx ON office_kudos (organization_id, to_profile_id, is_seen);
