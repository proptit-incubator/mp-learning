ALTER TABLE skill ADD COLUMN icon varchar(40) NOT NULL DEFAULT '';
--> statement-breakpoint
UPDATE skill SET icon = sample.icon
FROM (VALUES
  ('lắng nghe và làm rõ nhu cầu', 'ear'),
  ('xử lý khách bức xúc', 'flame'),
  ('giải thích rõ ràng, dễ hiểu', 'message-circle'),
  ('đưa giải pháp và cam kết cụ thể', 'handshake'),
  ('giữ chân khách muốn hủy', 'heart-handshake'),
  ('mở đầu và vượt qua từ chối', 'door-open')
) AS sample(name, icon)
WHERE lower(skill.name) = sample.name;
--> statement-breakpoint
ALTER TABLE job_role
  ADD COLUMN image_url text NOT NULL DEFAULT '',
  ADD COLUMN salary_min integer,
  ADD COLUMN salary_max integer,
  ADD COLUMN jd_file_key text NOT NULL DEFAULT '',
  ADD COLUMN jd_file_name text NOT NULL DEFAULT '',
  ADD CONSTRAINT job_role_salary_check CHECK (
    (salary_min IS NULL OR salary_min >= 0) AND (salary_max IS NULL OR salary_min IS NULL OR salary_max >= salary_min)
  );
