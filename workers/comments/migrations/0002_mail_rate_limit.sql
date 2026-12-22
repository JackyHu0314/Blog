-- Only abuse-prevention data is recorded for private messages.
CREATE TABLE IF NOT EXISTS mail_attempts (
  ip_hash TEXT NOT NULL,
  attempted_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS mail_attempts_time ON mail_attempts(attempted_at);
CREATE INDEX IF NOT EXISTS mail_attempts_ip ON mail_attempts(ip_hash);
