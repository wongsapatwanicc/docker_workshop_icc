-- ไฟล์นี้รันอัตโนมัติ "ครั้งแรกครั้งเดียว" ตอนที่ volume ของ db ยังว่าง
CREATE TABLE todos (
  id         SERIAL PRIMARY KEY,
  title      TEXT        NOT NULL,
  done       BOOLEAN     NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO todos (title, done) VALUES
  ('ติดตั้ง Docker Desktop', true),
  ('รัน docker compose up', false),
  ('ต่อ DBeaver เข้า PostgreSQL', false);
