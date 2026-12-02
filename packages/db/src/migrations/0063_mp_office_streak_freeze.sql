ALTER TABLE office_profile ADD COLUMN streak_freezes integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE office_profile ADD CONSTRAINT office_profile_streak_freezes_check CHECK (streak_freezes >= 0);
--> statement-breakpoint
ALTER TABLE office_coin_transaction DROP CONSTRAINT office_coin_transaction_kind_check;
--> statement-breakpoint
ALTER TABLE office_coin_transaction ADD CONSTRAINT office_coin_transaction_kind_check CHECK (kind IN ('EARN','LEVEL_UP','PURCHASE','CORRECTION','STREAK_FREEZE'));
--> statement-breakpoint
CREATE TABLE office_streak_protection (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES profile(id) ON DELETE CASCADE,
  business_day date NOT NULL,
  source varchar(10) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT office_streak_protection_day_key UNIQUE (organization_id, profile_id, business_day),
  CONSTRAINT office_streak_protection_source_check CHECK (source IN ('MONTHLY','PURCHASED'))
);
