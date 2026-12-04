-- BrainBridge V1 schema (PostgreSQL 16 + pgvector).
-- Every tenant-owned table carries organization_id; every query filters on it.
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS organizations (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  plan        TEXT NOT NULL DEFAULT 'Trial',
  settings    JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS users (
  id              TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  email           TEXT NOT NULL,
  role            TEXT NOT NULL CHECK (role IN ('Admin','Manager','Reviewer','Employee','Successor','HR')),
  team            TEXT NOT NULL DEFAULT 'General',
  password_hash   TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS users_email_uq ON users (lower(email));
CREATE INDEX IF NOT EXISTS users_org_idx ON users (organization_id);

CREATE TABLE IF NOT EXISTS knowledge_items (
  id                  TEXT PRIMARY KEY,
  organization_id     TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  title               TEXT NOT NULL,
  type                TEXT NOT NULL,
  area                TEXT NOT NULL,
  owner_id            TEXT REFERENCES users(id) ON DELETE SET NULL,
  status              TEXT NOT NULL CHECK (status IN ('Draft','Review','Verified','Outdated','Archived','Rejected')),
  confidentiality     TEXT NOT NULL DEFAULT 'Internal' CHECK (confidentiality IN ('Internal','Restricted')),
  coverage            INT  NOT NULL DEFAULT 0 CHECK (coverage BETWEEN 0 AND 100),
  description         TEXT NOT NULL,
  steps               JSONB NOT NULL DEFAULT '[]'::jsonb,
  exceptions          JSONB NOT NULL DEFAULT '[]'::jsonb,
  contacts            JSONB NOT NULL DEFAULT '[]'::jsonb,
  gaps                JSONB NOT NULL DEFAULT '[]'::jsonb,
  source              TEXT NOT NULL DEFAULT 'Manual entry',
  source_interview_id TEXT,
  review_date         TIMESTAMPTZ,
  verified_at         TIMESTAMPTZ,
  verified_by         TEXT REFERENCES users(id) ON DELETE SET NULL,
  review_note         TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS knowledge_org_status_idx ON knowledge_items (organization_id, status);
CREATE INDEX IF NOT EXISTS knowledge_org_area_idx ON knowledge_items (organization_id, area);

CREATE TABLE IF NOT EXISTS knowledge_versions (
  id                BIGSERIAL PRIMARY KEY,
  knowledge_item_id TEXT NOT NULL REFERENCES knowledge_items(id) ON DELETE CASCADE,
  version           INT  NOT NULL,
  description       TEXT NOT NULL,
  steps             JSONB NOT NULL DEFAULT '[]'::jsonb,
  exceptions        JSONB NOT NULL DEFAULT '[]'::jsonb,
  contacts          JSONB NOT NULL DEFAULT '[]'::jsonb,
  edited_by         TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (knowledge_item_id, version)
);

CREATE TABLE IF NOT EXISTS interviews (
  id              TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  area            TEXT NOT NULL,
  topic           TEXT NOT NULL,
  mode            TEXT NOT NULL CHECK (mode IN ('text','voice')),
  status          TEXT NOT NULL CHECK (status IN ('In Progress','Completed')),
  coverage        JSONB NOT NULL DEFAULT '{}'::jsonb,
  asked_slots     JSONB NOT NULL DEFAULT '[]'::jsonb,
  knowledge_id    TEXT REFERENCES knowledge_items(id) ON DELETE SET NULL,
  provider        TEXT NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS interviews_org_user_idx ON interviews (organization_id, user_id);

CREATE TABLE IF NOT EXISTS interview_messages (
  id           BIGSERIAL PRIMARY KEY,
  interview_id TEXT NOT NULL REFERENCES interviews(id) ON DELETE CASCADE,
  seq          INT  NOT NULL,
  role         TEXT NOT NULL CHECK (role IN ('assistant','user')),
  slot         TEXT,
  text         TEXT NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (interview_id, seq)
);

CREATE TABLE IF NOT EXISTS transfer_plans (
  id              TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  title           TEXT NOT NULL,
  area            TEXT NOT NULL,
  owner_id        TEXT REFERENCES users(id) ON DELETE SET NULL,
  successor_id    TEXT REFERENCES users(id) ON DELETE SET NULL,
  status          TEXT NOT NULL CHECK (status IN ('Planned','In Progress','Ready for verification','Verified')),
  due             TIMESTAMPTZ,
  readiness_note  TEXT,
  verified_by     TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS transfers_org_idx ON transfer_plans (organization_id);

CREATE TABLE IF NOT EXISTS transfer_tasks (
  id               TEXT PRIMARY KEY,
  transfer_plan_id TEXT NOT NULL REFERENCES transfer_plans(id) ON DELETE CASCADE,
  position         INT  NOT NULL,
  title            TEXT NOT NULL,
  status           TEXT NOT NULL CHECK (status IN ('Pending','In Progress','Completed')),
  evidence         TEXT
);

CREATE TABLE IF NOT EXISTS documents (
  id              TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  type            TEXT NOT NULL,
  status          TEXT NOT NULL CHECK (status IN ('Indexed','Processing','Failed')),
  size_bytes      BIGINT NOT NULL DEFAULT 0,
  area            TEXT NOT NULL DEFAULT 'General',
  text            TEXT NOT NULL DEFAULT '',
  uploaded_by     TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS documents_org_idx ON documents (organization_id);

CREATE TABLE IF NOT EXISTS document_links (
  document_id       TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  knowledge_item_id TEXT NOT NULL REFERENCES knowledge_items(id) ON DELETE CASCADE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (document_id, knowledge_item_id)
);

-- Retrieval index: one row per knowledge chunk, embedding + model/version (spec: "Embedding model/version is stored").
CREATE TABLE IF NOT EXISTS embeddings (
  id                BIGSERIAL PRIMARY KEY,
  organization_id   TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  knowledge_item_id TEXT NOT NULL REFERENCES knowledge_items(id) ON DELETE CASCADE,
  chunk             TEXT NOT NULL,
  embedding         vector(256) NOT NULL,
  model             TEXT NOT NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS embeddings_org_item_idx ON embeddings (organization_id, knowledge_item_id);
CREATE INDEX IF NOT EXISTS embeddings_hnsw_idx ON embeddings USING hnsw (embedding vector_cosine_ops);

CREATE TABLE IF NOT EXISTS audit_events (
  id              TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  actor_id        TEXT,
  action          TEXT NOT NULL,
  detail          TEXT NOT NULL,
  tone            TEXT NOT NULL DEFAULT 'info',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_org_time_idx ON audit_events (organization_id, created_at DESC);
