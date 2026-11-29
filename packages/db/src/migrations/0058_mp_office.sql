CREATE TABLE office_event_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES profile(id) ON DELETE CASCADE,
  event_type varchar(64) NOT NULL,
  schema_version integer NOT NULL DEFAULT 1,
  source_type varchar(32) NOT NULL,
  source_id text NOT NULL,
  dedupe_key text NOT NULL,
  payload jsonb NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  status varchar(10) NOT NULL DEFAULT 'PENDING',
  attempts integer NOT NULL DEFAULT 0,
  last_error text,
  result jsonb,
  processed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT office_event_outbox_dedupe_key UNIQUE (dedupe_key),
  CONSTRAINT office_event_outbox_status_check CHECK (status IN ('PENDING','PROCESSED','SKIPPED','FAILED'))
);
--> statement-breakpoint
CREATE INDEX office_event_outbox_status_idx ON office_event_outbox (status, created_at);
--> statement-breakpoint
CREATE TABLE office_profile (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES profile(id) ON DELETE CASCADE,
  total_xp integer NOT NULL DEFAULT 0,
  level integer NOT NULL DEFAULT 1,
  coin_balance integer NOT NULL DEFAULT 0,
  curve_version integer NOT NULL DEFAULT 1,
  celebrated_level integer NOT NULL DEFAULT 1,
  view_mode varchar(10) NOT NULL DEFAULT 'office',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT office_profile_org_profile_key UNIQUE (organization_id, profile_id),
  CONSTRAINT office_profile_xp_check CHECK (total_xp >= 0),
  CONSTRAINT office_profile_level_check CHECK (level >= 1),
  CONSTRAINT office_profile_coin_check CHECK (coin_balance >= 0),
  CONSTRAINT office_profile_view_mode_check CHECK (view_mode IN ('office','classic'))
);
--> statement-breakpoint
CREATE TABLE office_xp_event (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES profile(id) ON DELETE CASCADE,
  rule varchar(48) NOT NULL,
  source_type varchar(32) NOT NULL,
  source_id text NOT NULL,
  award_key text NOT NULL,
  xp integer NOT NULL,
  rule_version integer NOT NULL,
  outbox_event_id uuid REFERENCES office_event_outbox(id) ON DELETE SET NULL,
  business_day date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT office_xp_event_award_key UNIQUE (organization_id, profile_id, award_key),
  CONSTRAINT office_xp_event_xp_check CHECK (xp > 0)
);
--> statement-breakpoint
CREATE INDEX office_xp_event_profile_created_idx ON office_xp_event (organization_id, profile_id, created_at);
--> statement-breakpoint
CREATE INDEX office_xp_event_profile_day_idx ON office_xp_event (organization_id, profile_id, business_day, rule);
--> statement-breakpoint
CREATE TABLE office_coin_transaction (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES profile(id) ON DELETE CASCADE,
  amount integer NOT NULL,
  kind varchar(16) NOT NULL,
  idempotency_key text NOT NULL,
  reference_type varchar(32) NOT NULL,
  reference_id text NOT NULL,
  rule_version integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT office_coin_transaction_idempotency_key UNIQUE (organization_id, profile_id, idempotency_key),
  CONSTRAINT office_coin_transaction_amount_check CHECK (amount <> 0),
  CONSTRAINT office_coin_transaction_kind_check CHECK (kind IN ('EARN','LEVEL_UP','PURCHASE','CORRECTION'))
);
--> statement-breakpoint
CREATE INDEX office_coin_transaction_profile_created_idx ON office_coin_transaction (organization_id, profile_id, created_at);
--> statement-breakpoint
CREATE TABLE office_item (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  key varchar(64) NOT NULL,
  category varchar(24) NOT NULL,
  rarity varchar(16) NOT NULL,
  collection varchar(48) NOT NULL,
  price_coin integer,
  level_required integer NOT NULL DEFAULT 1,
  granted_at_level integer,
  zone varchar(10) NOT NULL,
  footprint_width integer NOT NULL DEFAULT 1,
  footprint_depth integer NOT NULL DEFAULT 1,
  variants jsonb NOT NULL DEFAULT '[]'::jsonb,
  asset_key varchar(64) NOT NULL,
  asset_license varchar(64) NOT NULL,
  is_published boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT office_item_org_key UNIQUE (organization_id, key),
  CONSTRAINT office_item_price_check CHECK (price_coin IS NULL OR price_coin > 0),
  CONSTRAINT office_item_zone_check CHECK (zone IN ('desk','wall','floor')),
  CONSTRAINT office_item_footprint_check CHECK (footprint_width >= 1 AND footprint_depth >= 1)
);
--> statement-breakpoint
CREATE TABLE office_purchase (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES profile(id) ON DELETE CASCADE,
  item_id uuid NOT NULL REFERENCES office_item(id),
  price_coin integer NOT NULL,
  idempotency_key uuid NOT NULL,
  coin_transaction_id uuid NOT NULL REFERENCES office_coin_transaction(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT office_purchase_idempotency_key UNIQUE (organization_id, profile_id, idempotency_key),
  CONSTRAINT office_purchase_price_check CHECK (price_coin > 0)
);
--> statement-breakpoint
CREATE TABLE office_inventory (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES profile(id) ON DELETE CASCADE,
  item_id uuid NOT NULL REFERENCES office_item(id),
  acquired_via varchar(16) NOT NULL,
  purchase_id uuid REFERENCES office_purchase(id),
  is_new boolean NOT NULL DEFAULT true,
  acquired_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT office_inventory_owner_item_key UNIQUE (organization_id, profile_id, item_id),
  CONSTRAINT office_inventory_acquired_via_check CHECK (acquired_via IN ('PURCHASE','LEVEL_REWARD','GRANT'))
);
--> statement-breakpoint
CREATE TABLE office_workspace (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES profile(id) ON DELETE CASCADE,
  layout jsonb NOT NULL,
  revision integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT office_workspace_org_profile_key UNIQUE (organization_id, profile_id)
);
