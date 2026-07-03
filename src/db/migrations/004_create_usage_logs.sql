-- Migration: 004_create_usage_logs
-- Description: Create partitioned usage_logs table for request analytics
-- Created: 2026-07-03

CREATE TABLE IF NOT EXISTS usage_logs (
    id              UUID DEFAULT gen_random_uuid(),
    api_key_id      UUID NOT NULL,
    endpoint        VARCHAR(255),
    method          VARCHAR(10),
    status_code     INTEGER,
    response_time   INTEGER,
    ip_address      INET,
    rate_limited    BOOLEAN DEFAULT false,
    algorithm_used  VARCHAR(30),
    tokens_remaining INTEGER,
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    PRIMARY KEY (id, created_at)
) PARTITION BY RANGE (created_at);

-- Default partition catches any rows that don't match explicit range partitions.
-- In production, automate monthly partition creation via pg_partman or a cron job.
CREATE TABLE IF NOT EXISTS usage_logs_default PARTITION OF usage_logs DEFAULT;

CREATE INDEX IF NOT EXISTS idx_usage_api_key ON usage_logs(api_key_id);
CREATE INDEX IF NOT EXISTS idx_usage_created ON usage_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_usage_rate_limited ON usage_logs(rate_limited) WHERE rate_limited = true;
