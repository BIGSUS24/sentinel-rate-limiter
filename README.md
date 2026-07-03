# Sentinel — Distributed Rate Limiting Gateway

[![Node.js](https://img.shields.io/badge/Node.js-20.x-green.svg)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/Express-4.21.x-blue.svg)](https://expressjs.com/)
[![Redis](https://img.shields.io/badge/Redis-7.x-red.svg)](https://redis.io/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16.x-blue.svg)](https://www.postgresql.org/)
[![Docker](https://img.shields.io/badge/Docker-ready-blue.svg)](https://www.docker.com/)
[![License](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

**Sentinel** is a production-grade, distributed API gateway and self-service rate limiter built to demonstrate distributed systems patterns, real-world API security, and high-performance traffic control. It functions as a reverse proxy gateway where developers register, provision cryptographically hashed API keys with custom rate-limiting configurations, and route traffic with sub-millisecond overhead.

Sentinel features **five custom rate-limiting algorithms** implemented from scratch using **atomic Redis Lua scripts** to guarantee consistency across multi-node clusters and eliminate race conditions (TOCTOU) under concurrent spikes.

---

## Key Highlights

- 🚀 **5 Rate Limiting Algorithms**: Fixed Window, Sliding Window Log, Sliding Window Counter, Token Bucket, and Leaky Bucket.
- ⚛️ **Atomic Distributed State**: State is centralized in Redis, using custom Lua scripts for single-trip execution, preventing race conditions under high concurrency.
- 🔑 **Cryptographic API Key Management**: Key authentication uses prefix matching and `SHA-256` hashing (similar to Stripe). Includes secure rotation, expiry, and configurable rate limits per key.
- 📊 **Real-time Analytics**: Tracks request statistics (allowed vs. rate-limited, response times, active endpoints) using monthly **PostgreSQL Range Partitioning** for optimal query performance.
- ⚡ **High Performance & Scalability**: Caches key configurations in Redis with invalidation hooks, minimizing PostgreSQL queries on hot paths.
- 🛡️ **API Security Best Practices**: Implements Helmet headers, CORS policies, JWT-based management auth, request ID correlation, and timing-safe comparisons.
- 🐳 **Dockerized Sandbox**: Full stack orchestrations ready with PostgreSQL, Redis, and API node configurations featuring robust Docker Healthchecks.
- 🧪 **Thorough Testing Suite**: Backed by unit tests, API integration tests with mock layers, and pre-configured load-testing profiles.

---

## Technology Stack

- **Core**: Node.js, Express.js
- **Data Stores**: Redis (Distributed State & Caching), PostgreSQL (Persistent Accounts & Analytics)
- **Security**: jsonwebtoken (JWT), bcryptjs (Auth hashing), SHA-256 (API key hashing)
- **Validation**: Joi
- **Logging**: Winston, Morgan
- **Testing**: Jest, Supertest, Artillery (Load testing)
- **Orchestration**: Docker, Docker Compose

---

## Directory Architecture

```
├── docker-compose.yml              # Multi-container orchestration (App, Redis, DB)
├── Dockerfile                      # Multi-stage production Node.js build
├── jest.config.js                  # Test configuration & coverage limits
├── package.json                    # Application manifest & scripts
│
├── src/
│   ├── app.js                      # Express middleware chain & route aggregator
│   ├── server.js                   # Node server entry point & graceful shutdown hooks
│   │
│   ├── config/                     # Centralized settings (Postgres, Redis, Winston)
│   ├── db/                         # PostgreSQL database migrations & seeds
│   ├── rate-limiters/              # Limiter engines (Base class & Factory registry)
│   ├── lua/                        # Atomic Lua scripts executing rate evaluations
│   ├── middleware/                 # Auth guards, security, error, & logging hooks
│   ├── models/                     # Postgres query models (User, ApiKey, Analytics)
│   ├── services/                   # Core business logic handlers (Auth, Key, Analytics)
│   ├── validators/                 # Joi payload and query constraints
│   └── utils/                      # Helper libraries (Errors, API Response, Crypto)
│
├── tests/
│   ├── setup.js                    # Global Jest setup & service mock engines
│   ├── unit/                       # Rate limit logic and crypto tests
│   ├── integration/                # Supertest API endpoint validations
│   └── load/                       # Artillery load spike configurations
│
└── docs/                           # Deep-dive guides
    ├── ARCHITECTURE.md             # Detailed System Design & diagrams
    ├── ALGORITHMS.md               # Rate limiting mathematical analyses
    ├── API.md                      # Detailed API Reference (Swagger-style)
    └── DEPLOYMENT.md               # Production deployment instructions
```

---

## Getting Started

### Prerequisites

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (Recommended)
- **OR** Node.js v20.x, Redis v7.x, and PostgreSQL v16.x installed locally.

### Running with Docker (Recommended)

1. Clone this repository and navigate to the project directory:
   ```bash
   git clone https://github.com/yourusername/sentinel.git
   cd sentinel
   ```

2. Spin up the entire infrastructure stack:
   ```bash
   docker compose up --build
   ```
   This command starts:
   - **PostgreSQL** on port `5432`
   - **Redis** on port `6379`
   - **Sentinel API Gateway** on port `3000`

3. The seed script runs automatically during startup. You can also run the seed manually inside the container to generate test accounts and keys:
   ```bash
   docker compose exec api npm run seed
   ```

### Running Locally for Development

1. Install dependencies:
   ```bash
   npm install
   ```

2. Create your local `.env` configuration file:
   ```bash
   cp .env.example .env
   ```

3. Ensure PostgreSQL and Redis are running locally, then initialize database tables and apply migrations:
   ```bash
   npm run migrate
   ```

4. Populate sample users and key configurations:
   ```bash
   npm run seed
   ```

5. Start the development server with live reload:
   ```bash
   npm run dev
   ```

---

## Testing & Verification

### Running Automated Tests
Sentinel includes a full test suite utilizing Jest and Supertest, complete with inline Redis and PostgreSQL mock layers allowing immediate test execution without external dependencies:

```bash
# Run all unit and integration tests
npm test

# Run unit tests only
npm run test:unit

# Run integration tests only
npm run test:integration
```

### Running Load Tests
Verify rate limiting response times, headers, and HTTP 429 block behavior using Artillery. Ensure Sentinel is running locally on port `3000` first:

```bash
# Execute load test spike simulations
npx artillery run tests/load/artillery.yml
```

---

## API Documentation Quick Reference

Detailed endpoint specs can be found in [docs/API.md](file:///e:/cheat/rate%20limiter/docs/API.md).

### Gateway Protected Endpoints (Requires `X-API-Key`)
- `GET /api/v1/gateway/ping` — Lightweight status check
- `GET /api/v1/gateway/resource` — Fetch mock resource data
- `POST /api/v1/gateway/resource` — Create mock resource data
- `GET /api/v1/gateway/slow` — Simulated slow query path (2 seconds delay)
- `GET /api/v1/gateway/burst` — Simulated burst traffic check

### Developer Management Endpoints (Requires `Authorization: Bearer <JWT>`)
- `POST /api/v1/auth/register` — Sign up developer account
- `POST /api/v1/auth/login` — Sign in and get JWT token pair
- `POST /api/v1/api-keys` — Create API key with custom rate settings
- `POST /api/v1/api-keys/:id/rotate` — Rotate API key
- `GET /api/v1/analytics/usage` — Fetch system-wide query statistics

---

## License

This project is licensed under the MIT License - see the LICENSE file for details.
