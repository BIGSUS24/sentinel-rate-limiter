# Sentinel — Production Deployment Guide

This document provides a guide for deploying Sentinel to production environments (AWS, GCP, Kubernetes, etc.), configuring cluster services, and running database maintenance.

---

## Production Architecture Checklist

```
                      Internet (Client HTTPS requests)
                                     │
                                     ▼
                          [ HTTPS Load Balancer ]
                        (SSL termination, e.g. AWS ALB)
                                     │
                 ┌───────────────────┼───────────────────┐
                 ▼                   ▼                   ▼
          [ Sentinel Node 1 ] [ Sentinel Node 2 ] [ Sentinel Node 3 ]
                 │                   │                   │
                 └─────────┬─────────┴─────────┬─────────┘
                           │                   │
                           ▼                   ▼
                   [ Redis Cluster ]  [ Postgres primary ]
                   - Shared State      - Persistent Users, Keys
                   - Lua evaluations   - Partitioned logs
```

1. **SSL/TLS Termination**: Handled at the Load Balancer level (e.g. AWS Application Load Balancer or Cloudflare). Sentinel runs on HTTP inside the private VPC.
2. **Reverse Proxy Configuration**: Ensure the load balancer sets the proper headers (`X-Forwarded-For`, `X-Forwarded-Proto`). Sentinel has `app.set('trust proxy', true)` configured, enabling correct client IP tracking for geo-limits.
3. **Stateless Scale**: Spawn multiple instances of the Sentinel Docker container across regions. They share state atomically via the central Redis cluster.

---

## Environment Variables Configuration

In production, inject settings using secure cloud keys (AWS Secrets Manager, Kubernetes Secrets):

| Variable | Description | Example Value |
|---|---|---|
| `NODE_ENV` | Mode check (must be set to `production`) | `production` |
| `PORT` | Listening API port | `3000` |
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://user:secret@pg-instance:5432/db` |
| `REDIS_URL` | Redis connection endpoint | `redis://redis-cluster:6379` |
| `JWT_SECRET` | Cryptographic secret for signing tokens | *Generate a 64-character random hex string* |
| `JWT_EXPIRES_IN` | Access token duration | `15m` |
| `JWT_REFRESH_EXPIRES_IN` | Refresh token duration | `7d` |
| `LOG_LEVEL` | Level of logging granularity | `info` |

---

## Horizontal Scaling Considerations

### 1. Redis Throughput
As traffic increases, Redis becomes the primary database load bottleneck due to constant Lua evaluations.
- Use a managed Redis service (like AWS ElastiCache) with cluster mode enabled.
- Ensure proper Redis CPU alert thresholds ($>75\%$) are set.
- All Lua script keys are hashed properly. In a clustered environment, ensure you understand key slot allocation. (Sentinel rate limiter keys use single-key routing to ensure they resolve to the same hash slot).

### 2. PostgreSQL Connection Pool
When running 20+ stateless Sentinel nodes, they can exceed Postgres maximum connection limits.
- Set the pg connection pool size using database configuration environment overrides.
- In high-throughput deployments, use connection poolers like **PgBouncer** in transaction mode between the Sentinel instances and PostgreSQL.

---

## Logging & Monitoring

### Structured JSON Logs
Sentinel uses Winston to output structured JSON in production:
```json
{"level":"info","message":"Rate limit exceeded","apiKeyId":"3c02d58a-ef83-4a3b-82a1-fa8936d93427","algorithm":"token-bucket","limit":100,"remaining":0,"retryAfterMs":15000,"requestId":"e6f49a21-948f-4318-9c4c-83b40d3f6d72","path":"/gateway/ping","service":"sentinel","timestamp":"2026-07-03T13:26:36.000Z"}
```
Feed these logs to centralized log aggregators (Elasticsearch/Logstash/Kibana, AWS CloudWatch, Datadog) to alert on security events or rate limit spike violations.

### Health Endpoints
- **Liveness probe** (for Kubernetes container status):
  `GET /api/v1/health` (Checks if server is running)
- **Readiness probe** (for load balancer target groups):
  `GET /api/v1/health/ready` (Checks connection status of Redis and PostgreSQL; returns HTTP 503 if any dependency is down)
