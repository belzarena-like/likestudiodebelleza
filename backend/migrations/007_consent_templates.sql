-- Migration 007: consent templates (PostgreSQL)
-- The app applies this by itself at startup. Kept here as a reference and for
-- running it by hand. The original templates are inserted by the app.

ALTER TYPE consenttype ADD VALUE IF NOT EXISTS 'CUSTOM';

CREATE TABLE IF NOT EXISTS consent_templates (
    id SERIAL PRIMARY KEY,
    slug VARCHAR(80) NOT NULL UNIQUE,
    name VARCHAR(180) NOT NULL,
    description VARCHAR(300),
    consent_type consenttype NOT NULL,
    is_builtin BOOLEAN NOT NULL,
    is_active BOOLEAN NOT NULL,
    created_at TIMESTAMP NOT NULL,
    updated_at TIMESTAMP NOT NULL
);

CREATE TABLE IF NOT EXISTS consent_template_versions (
    id SERIAL PRIMARY KEY,
    template_id INTEGER NOT NULL REFERENCES consent_templates(id),
    version INTEGER NOT NULL,
    content JSON NOT NULL,
    created_at TIMESTAMP NOT NULL,
    UNIQUE (template_id, version)
);

ALTER TABLE consents
    ADD COLUMN IF NOT EXISTS template_version_id INTEGER REFERENCES consent_template_versions(id),
    ADD COLUMN IF NOT EXISTS form_data JSON;
