CREATE TABLE IF NOT EXISTS source_workspaces (
  workspace_id text PRIMARY KEY, scope jsonb NOT NULL,
  writer_epoch bigint NOT NULL DEFAULT 0 CHECK (writer_epoch >= 0),
  head_sequence bigint NOT NULL DEFAULT 0 CHECK (head_sequence >= 0),
  head_revision jsonb NOT NULL, snapshot bytea NOT NULL,
  manifest jsonb NOT NULL, manifest_hash text NOT NULL,
  projector_id text, projection_ack jsonb, projection_error jsonb
);
CREATE TABLE IF NOT EXISTS source_memberships (
  workspace_id text NOT NULL REFERENCES source_workspaces,
  user_id text NOT NULL, role text NOT NULL CHECK (role IN ('owner','editor','viewer')),
  version bigint NOT NULL DEFAULT 1, revoked boolean NOT NULL DEFAULT false,
  revocation_epoch bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (workspace_id,user_id)
);
CREATE TABLE IF NOT EXISTS source_sessions (
  token_hash text PRIMARY KEY, workspace_id text NOT NULL, user_id text NOT NULL,
  membership_version bigint NOT NULL, revocation_epoch bigint NOT NULL DEFAULT 0, expires_at timestamptz NOT NULL,
  FOREIGN KEY (workspace_id,user_id) REFERENCES source_memberships
);
ALTER TABLE source_memberships ADD COLUMN IF NOT EXISTS revocation_epoch bigint NOT NULL DEFAULT 0;
ALTER TABLE source_sessions ADD COLUMN IF NOT EXISTS revocation_epoch bigint NOT NULL DEFAULT 0;
CREATE OR REPLACE FUNCTION source_membership_revoke_epoch() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.revoked AND NOT OLD.revoked THEN NEW.revocation_epoch := OLD.revocation_epoch + 1;
  ELSE NEW.revocation_epoch := OLD.revocation_epoch; END IF;
  RETURN NEW;
END
$$;
CREATE OR REPLACE TRIGGER source_membership_revoke_epoch BEFORE UPDATE ON source_memberships
FOR EACH ROW EXECUTE FUNCTION source_membership_revoke_epoch();
CREATE TABLE IF NOT EXISTS source_blobs (
  workspace_id text NOT NULL REFERENCES source_workspaces,
  hash text NOT NULL, bytes bigint NOT NULL CHECK (bytes >= 0),
  PRIMARY KEY (workspace_id,hash)
);
CREATE TABLE IF NOT EXISTS source_commits (
  workspace_id text NOT NULL REFERENCES source_workspaces,
  sequence bigint NOT NULL CHECK (sequence > 0),
  revision_id text NOT NULL, operation_id text NOT NULL,
  mutation_kind text NOT NULL DEFAULT 'source_append' CHECK (mutation_kind = 'source_append'),
  request_hash text NOT NULL, receipt jsonb NOT NULL, update bytea NOT NULL,
  manifest jsonb NOT NULL, manifest_hash text NOT NULL,
  PRIMARY KEY (workspace_id,sequence), UNIQUE (workspace_id,revision_id), UNIQUE (workspace_id,operation_id)
);
CREATE TABLE IF NOT EXISTS source_outbox (
  workspace_id text NOT NULL, sequence bigint NOT NULL, delivered boolean NOT NULL DEFAULT false,
  PRIMARY KEY (workspace_id,sequence),
  FOREIGN KEY (workspace_id,sequence) REFERENCES source_commits
);
