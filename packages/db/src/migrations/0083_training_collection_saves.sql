CREATE TABLE training_collection_save (
  employee_id uuid NOT NULL REFERENCES employee(id) ON DELETE CASCADE,
  collection_id uuid NOT NULL REFERENCES training_collection(id) ON DELETE CASCADE,
  CONSTRAINT training_collection_save_pk PRIMARY KEY (employee_id, collection_id)
);
--> statement-breakpoint
CREATE INDEX training_collection_save_collection_idx ON training_collection_save (collection_id);
