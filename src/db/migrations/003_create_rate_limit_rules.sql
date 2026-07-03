-- Migration: 003_create_rate_limit_rules
-- Description: Create rate_limit_rules table for per-endpoint overrides
-- Created: 2026-07-03

CREATE TABLE IF NOT EXISTS rate_limit_rules (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    api_key_id      UUID NOT NULL REFERENCES api_keys(id) ON DELETE CASCADE,
    endpoint        VARCHAR(255) DEFAULT '*',
    method          VARCHAR(10) DEFAULT '*',
    max_requests    INTEGER NOT NULL,
    window_size_ms  INTEGER NOT NULL,
    algorithm       VARCHAR(30) NOT NULL
                    CHECK (algorithm IN (
                        'fixed-window',
                        'sliding-window-log',
                        'sliding-window-counter',
                        'token-bucket',
                        'leaky-bucket'
                    )),
    priority        INTEGER DEFAULT 0,
    is_active       BOOLEAN DEFAULT true,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rules_api_key ON rate_limit_rules(api_key_id);
CREATE INDEX IF NOT EXISTS idx_rules_endpoint ON rate_limit_rules(endpoint);
