-- Google onboarding: a new user signs in with Google, picks who they are, and their account
-- waits for approval. A principal can apply for a brand-new institution, approved by the platform admin.

ALTER TABLE institutions
  ADD COLUMN approval_status text NOT NULL DEFAULT 'approved' CHECK (approval_status IN ('pending','approved','rejected')),
  ADD COLUMN approval_note text,
  ADD COLUMN approved_at timestamptz,
  ADD COLUMN approved_by uuid REFERENCES users(id) ON DELETE SET NULL;

-- new institutions accept self sign-up by default (every sign-up still needs approval by the institution)
ALTER TABLE institution_settings ALTER COLUMN allow_self_registration SET DEFAULT true;

-- what the person asked for at sign-up, shown to the approver
ALTER TABLE users ADD COLUMN signup_note jsonb;
