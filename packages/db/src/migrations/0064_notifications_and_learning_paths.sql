CREATE TABLE notification (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES profile(id) ON DELETE CASCADE,
  type varchar(32) NOT NULL,
  course_id uuid REFERENCES course(id) ON DELETE CASCADE,
  actor_profile_id uuid REFERENCES profile(id) ON DELETE SET NULL,
  subject_id uuid,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  dedupe_key varchar(200),
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT notification_profile_dedupe_key UNIQUE (profile_id, dedupe_key),
  CONSTRAINT notification_type_check CHECK (type IN ('COURSE_ASSIGNED','ASSIGNMENT_DUE','RECERTIFICATION_DUE','EXERCISE_PUBLISHED','SUBMISSION_GRADED','SUBMISSION_RECEIVED','COURSE_COMPLETED','NEWSFEED_POST','NEWSFEED_COMMENT','LIVE_SESSION_REMINDER','LIVE_SESSION_UPDATED','PATH_ASSIGNED'))
);
--> statement-breakpoint
CREATE INDEX notification_inbox_idx ON notification (organization_id, profile_id, created_at);
--> statement-breakpoint
CREATE INDEX notification_unread_idx ON notification (organization_id, profile_id) WHERE read_at IS NULL;
--> statement-breakpoint
ALTER TABLE onboarding_path ADD COLUMN kind varchar(12) NOT NULL DEFAULT 'ONBOARDING';
--> statement-breakpoint
ALTER TABLE onboarding_path ADD CONSTRAINT onboarding_path_kind_check CHECK (kind IN ('ONBOARDING','DEVELOPMENT'));
--> statement-breakpoint
ALTER TABLE onboarding_path ADD COLUMN is_open boolean NOT NULL DEFAULT false;
--> statement-breakpoint
ALTER TABLE onboarding_path_stage DROP CONSTRAINT onboarding_path_stage_kind_check;
--> statement-breakpoint
ALTER TABLE onboarding_path_stage ADD CONSTRAINT onboarding_path_stage_kind_check CHECK (kind IN ('CULTURE','INDUSTRY','PROJECT','STEP'));
--> statement-breakpoint
ALTER TABLE onboarding_path_member ADD COLUMN source varchar(8) NOT NULL DEFAULT 'ASSIGNED';
--> statement-breakpoint
ALTER TABLE onboarding_path_member ADD CONSTRAINT onboarding_path_member_source_check CHECK (source IN ('ASSIGNED','SELF'));
--> statement-breakpoint
CREATE INDEX onboarding_path_open_idx ON onboarding_path (organization_id) WHERE is_open AND status = 'ACTIVE';
