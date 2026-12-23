-- Sign-up with phone/email + password, and proof documents ("who am I") attached to a sign-up request.

ALTER TABLE users ADD COLUMN phone_verified_at timestamptz;

CREATE TABLE signup_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  file_id uuid NOT NULL REFERENCES files(id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'other'
    CHECK (kind IN ('id_card','certificate','license','appointment_letter','student_card','family_book','other')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX signup_documents_user ON signup_documents (user_id);

ALTER TABLE signup_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE signup_documents FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON signup_documents USING (app_bypass() OR institution_id = app_tenant())
  WITH CHECK (app_bypass() OR institution_id = app_tenant());
