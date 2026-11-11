-- Institutions created before 002 never chose a sign-up policy (false was just the old default).
-- Open them too; every sign-up still needs approval, and a principal can close it in settings.
UPDATE institution_settings SET allow_self_registration = true WHERE NOT allow_self_registration;
