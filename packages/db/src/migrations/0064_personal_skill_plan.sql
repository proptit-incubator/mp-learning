CREATE TABLE personal_skill_plan_item (
  organization_id uuid NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES profile(id) ON DELETE CASCADE,
  skill_id uuid NOT NULL REFERENCES skill(id) ON DELETE CASCADE,
  added_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT personal_skill_plan_item_pk PRIMARY KEY (organization_id, profile_id, skill_id)
);
--> statement-breakpoint
CREATE INDEX personal_skill_plan_item_skill_idx ON personal_skill_plan_item (skill_id);
