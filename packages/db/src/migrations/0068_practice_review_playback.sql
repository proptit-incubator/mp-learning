ALTER TABLE practice_call ADD COLUMN review_playback_seconds integer;
--> statement-breakpoint
ALTER TABLE practice_call ADD CONSTRAINT practice_call_review_playback_check
  CHECK (review_playback_seconds IS NULL OR (status = 'ENDED' AND ended_at IS NOT NULL AND duration_seconds IS NOT NULL AND review_playback_seconds BETWEEN 0 AND duration_seconds));
