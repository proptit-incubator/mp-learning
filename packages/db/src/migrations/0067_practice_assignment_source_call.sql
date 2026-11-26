ALTER TABLE practice_assignment ADD COLUMN source_call_id uuid REFERENCES practice_call(id) ON DELETE SET NULL;
