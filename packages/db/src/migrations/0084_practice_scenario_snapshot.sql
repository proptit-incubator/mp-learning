ALTER TABLE "practice_call" ADD COLUMN "scenario_snapshot" jsonb;
--> statement-breakpoint
ALTER TABLE "practice_scenario" ADD COLUMN "critical_errors" text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE "skill" ADD COLUMN "aliases" jsonb DEFAULT '[]'::jsonb NOT NULL;
--> statement-breakpoint
ALTER TABLE "skill" DROP CONSTRAINT "skill_status_check", ADD CONSTRAINT "skill_status_check" CHECK ("status" IN ('DRAFT', 'ACTIVE', 'ARCHIVED'));
--> statement-breakpoint
CREATE TABLE "learning_coach_definition" (
  "organization_id" uuid PRIMARY KEY REFERENCES "organization" ("id") ON DELETE CASCADE,
  "revision" integer NOT NULL,
  "draft" jsonb NOT NULL,
  "published" jsonb
);
