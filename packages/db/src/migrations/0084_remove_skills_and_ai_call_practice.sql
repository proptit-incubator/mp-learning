ALTER TABLE "learning_path" DROP COLUMN "practice_scenario_id";
--> statement-breakpoint
DROP TABLE "learning_path_qa_decision";
--> statement-breakpoint
DROP TABLE "practice_assignment";
--> statement-breakpoint
DROP TABLE "practice_scenario_skill";
--> statement-breakpoint
DROP TABLE "skill_rating";
--> statement-breakpoint
DROP TABLE "personal_skill_plan_item";
--> statement-breakpoint
DROP TABLE "course_skill";
--> statement-breakpoint
DROP TABLE "job_role_skill";
--> statement-breakpoint
DROP TABLE "practice_call";
--> statement-breakpoint
DROP TABLE "practice_scenario";
--> statement-breakpoint
DROP TABLE "skill";
--> statement-breakpoint
UPDATE "organization"
SET "settings" = jsonb_set(
  "settings",
  '{ai}',
  ("settings" -> 'ai') - 'voiceCallModel' - 'voiceCallVoice' - 'voiceCallRecordingDays'
)
WHERE jsonb_typeof("settings" -> 'ai') = 'object'
  AND ("settings" -> 'ai') ?| ARRAY['voiceCallModel', 'voiceCallVoice', 'voiceCallRecordingDays'];
