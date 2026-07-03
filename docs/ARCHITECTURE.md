# Sentinel — Architecture & System Design

This document details the architecture, request flow lifecycle, caching strategies, database schema optimization, and security patterns implemented in Sentinel.

---

## Request Flow Lifecycle

Every request sent to the Sentinel API Gateway follows a structured pipeline:

```
                  Client Request (e.g. GET /gateway/ping)
                                    │
                                    ▼
                     [ 1. CORS & Security Headers ]
                                    │
                                    ▼
                    [ 2. Morgan HTTP Request Logger ]
                                    │
                                    ▼
                     [ 3. API Key Authentication ]
                      - Extract from X-API-Key
                      - SHA-256 hash lookup in Redis Cache
                      - Fallback to Postgres & Cache write
                                    │
                                    ▼
                      [ 4. Rate Limiter Middleware ]
                      - Load config (Algorithm, max, window)
                      - Call RateLimiter Engine
                      - Run atomic Lua script in Redis
                      - Attach X-RateLimit-* response headers
                                    │
                       ┌────────────┴────────────┐
                  [Allowed]                   [Denied]
                       │                         │
                       ▼                         ▼
             [ 5. Business Handler ]    [ 5. Error Handler ]
              - Return 200/201 JSON      - Return 429 Too Many
              - Record execution time      Requests + Retry-After
                       │                         │
                       └────────────┬────────────┘
                                    │ (setImmediate fire-and-forget)
                                    ▼
                       [ 6. Analytics Logging ]
                       - Insert usage log to partitioned db
```

---

## High Availability & Scalability Patterns

### 1. Stateless API Instances
The Sentinel Node.js/Express application is completely stateless. It does not store rate-limiting counters or active user sessions in local memory.
This design allows Sentinel to scale horizontally behind a Load Balancer (like AWS ALB or NGINX).

### 2. Multi-tier Caching (Read-Through pattern)
To maintain sub-millisecond middleware latency, Sentinel avoids querying PostgreSQL on every incoming request:
- **API Key Configuration Cache**: When an API key is verified, its metadata (associated user, rate limiting parameters) is cached in Redis with a TTL of 300 seconds (5 minutes) under the key `cache:apikey:{hash}`.
- **Cache Invalidation on Mutation**: When an API key's settings are updated or the key is rotated/revoked, the application triggers a cache eviction (`redis.del(cacheKey)`). Stale configurations are never served.

### 3. Database Write Performance (Fire-and-Forget Analytics)
Writing logs to PostgreSQL for every single HTTP request is a database write bottle-neck. Sentinel handles this by:
- Wrapping the analytics database write in `setImmediate()` to execute after the event loop completes.
- Database queries do not block client response deliveries.
- Errors on analytics insertions are caught and logged as warnings, protecting main API execution paths.

---

## Database Optimization: Partitioning

The `usage_logs` table accumulates millions of rows in production. To keep indices small and read/write performance high, Sentinel partitions this table by range on the `created_at` timestamp.

### Month-Based Range Partitioning
```sql
CREATE TABLE usage_logs (
    id              UUID DEFAULT gen_random_uuid(),
    api_key_id      UUID NOT NULL,
    status_code     INTEGER,
    response_time   INTEGER,
    rate_limited    BOOLEAN DEFAULT false,
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    PRIMARY KEY (id, created_at)
) PARTITION BY RANGE (created_at);
```
- In production, a background cron job creates partitions ahead of time (e.g. `usage_logs_2026_07`, `usage_logs_2026_08`).
- Old partitions can be archived or detached without triggering locking table rebuilds.

---

## Security Design

### Cryptographic Keys
Sentinel uses a Stripe-like API key design:
1. Keys are generated with a distinct prefix `sntnl_` followed by 64 hex characters (32 random bytes): `sntnl_abcdef1234...`.
2. The prefix `sntnl_` and first 8 characters are kept in plain text for identification (`key_prefix`).
3. The remaining characters are hashed using `SHA-256`.
4. Only the `key_hash` is stored in the database. If the database is compromised, the attacker cannot reconstruct the raw API keys.
5. Timing-safe comparison (`crypto.timingSafeEqual`) is used when comparing sensitive tokens to prevent side-channel timing analysis attacks.
