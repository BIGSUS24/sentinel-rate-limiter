-- Migration: 002_create_api_keys
-- Description: Create api_keys table for rate-limited API key management
-- Created: 2026-07-03

CREATE TABLE IF NOT EXISTS api_keys (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name            VARCHAR(100) NOT NULL,
    key_prefix      VARCHAR(12) NOT NULL,
    key_hash        VARCHAR(64) NOT NULL,
    algorithm       VARCHAR(30) DEFAULT 'token-bucket'
                    CHECK (algorithm IN (
                        'fixed-window',
                        'sliding-window-log',
                        'sliding-window-counter',
                        'token-bucket',
                        'leaky-bucket'
                    )),
    max_requests    INTEGER DEFAULT 100,
    window_size_ms  INTEGER DEFAULT 60000,
    burst_capacity  INTEGER DEFAULT 10,
    refill_rate     NUMERIC(10,2) DEFAULT 1.67,
    is_active       BOOLEAN DEFAULT true,
    expires_at      TIMESTAMPTZ,
    last_used_at    TIMESTAMPTZ,
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_api_keys_user_id ON api_keys(user_id);
CREATE INDEX IF NOT EXISTS idx_api_keys_key_prefix ON api_keys(key_prefix);
CREATE UNIQUE INDEX IF NOT EXISTS idx_api_keys_key_hash ON api_keys(key_hash);
CREATE INDEX IF NOT EXISTS idx_api_keys_active ON api_keys(is_active) WHERE is_active = true;
