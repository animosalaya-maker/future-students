-- Young pupils (e.g. kindergarten) may have no email or phone: they don't log in, their parents do.
-- The application still requires an email or phone for every other account.
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_check;
