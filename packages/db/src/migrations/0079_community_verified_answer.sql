ALTER TABLE community_question ADD COLUMN accepted_answer_id uuid;
--> statement-breakpoint
ALTER TABLE community_question ADD CONSTRAINT community_question_accepted_answer_id_fkey
  FOREIGN KEY (accepted_answer_id) REFERENCES community_answer(id) ON DELETE SET NULL;
