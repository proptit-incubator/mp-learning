ALTER TABLE office_daily_mission DROP CONSTRAINT office_daily_mission_kind_check;
--> statement-breakpoint
ALTER TABLE office_daily_mission ADD CONSTRAINT office_daily_mission_kind_check CHECK (kind IN ('ASSIGNED_PRACTICE','CONTINUE_COURSE','SKILL_PRACTICE','RETRY_CALL','REFRESH_SKILL','FREE_PRACTICE'));
--> statement-breakpoint
ALTER TABLE office_inventory DROP CONSTRAINT office_inventory_acquired_via_check;
--> statement-breakpoint
ALTER TABLE office_inventory ADD CONSTRAINT office_inventory_acquired_via_check CHECK (acquired_via IN ('PURCHASE','LEVEL_REWARD','SKILL_REWARD','GRANT'));
--> statement-breakpoint
CREATE TABLE office_skill_award (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES profile(id) ON DELETE CASCADE,
  skill_id uuid NOT NULL REFERENCES skill(id) ON DELETE CASCADE,
  item_key varchar(64) NOT NULL,
  level integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT office_skill_award_skill_key UNIQUE (organization_id, profile_id, skill_id),
  CONSTRAINT office_skill_award_level_check CHECK (level BETWEEN 1 AND 4)
);
