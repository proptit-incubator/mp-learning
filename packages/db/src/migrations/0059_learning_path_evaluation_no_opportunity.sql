ALTER TABLE learning_path_evaluation
  ALTER COLUMN score DROP NOT NULL,
  DROP CONSTRAINT learning_path_evaluation_score_check,
  ADD CONSTRAINT learning_path_evaluation_score_check CHECK (
    (score IS NOT NULL AND score BETWEEN 1 AND 5)
    OR (score IS NULL AND phase = 'on_the_job')
  );
