# Sentinel — API Reference Manual

The Sentinel API is divided into two distinct scopes:
1. **Management API**: Protected via JWT tokens (`Authorization: Bearer <JWT>`). Used by developers to manage accounts, keys, and view usage statistics.
2. **Gateway API**: Protected via custom API keys (`X-API-Key`). Used to test rate limiters.

---

## Authentication Schemes

### Management API (JWT)
Provide a JWT access token in the `Authorization` header:
```http
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

### Gateway API (X-API-Key)
Provide the raw API key in the `X-API-Key` header:
```http
X-API-Key: sntnl_7d1b3e8c9...
```

---

## Management Endpoints

### 1. Developer Registration
* **Endpoint**: `POST /api/v1/auth/register`
* **Auth Required**: None
* **Payload**:
  ```json
  {
    "email": "dev@company.com",
    "password": "securepassword123",
    "name": "Alex Developer"
  }
  ```
* **Response (201 Created)**:
  ```json
  {
    "success": true,
    "data": {
      "user": {
        "id": "e6f49a21-948f-4318-9c4c-83b40d3f6d72",
        "email": "dev@company.com",
        "name": "Alex Developer",
        "role": "developer"
      }
    },
    "timestamp": "2026-07-03T12:00:00.000Z"
  }
  ```

### 2. Developer Login
* **Endpoint**: `POST /api/v1/auth/login`
* **Auth Required**: None
* **Payload**:
  ```json
  {
    "email": "dev@company.com",
    "password": "securepassword123"
  }
  ```
* **Response (200 OK)**:
  ```json
  {
    "success": true,
    "data": {
      "user": {
        "id": "e6f49a21-948f-4318-9c4c-83b40d3f6d72",
        "email": "dev@company.com",
        "name": "Alex Developer"
      },
      "accessToken": "eyJhbGciOiJIUzI1Ni...",
      "refreshToken": "7d9a3b6f8c2e..."
    },
    "timestamp": "2026-07-03T12:00:05.000Z"
  }
  ```

### 3. Generate API Key
* **Endpoint**: `POST /api/v1/api-keys`
* **Auth Required**: JWT
* **Payload**:
  ```json
  {
    "name": "Production Frontend Key",
    "algorithm": "token-bucket",
    "maxRequests": 100,
    "windowSizeMs": 60000,
    "burstCapacity": 20,
    "refillRate": 1.67
  }
  ```
* **Response (201 Created)**:
  > [!IMPORTANT]
  > The `rawKey` field is returned **only once** in this response. It is cryptographically hashed and cannot be retrieved again.
  ```json
  {
    "success": true,
    "data": {
      "apiKey": {
        "id": "3c02d58a-ef83-4a3b-82a1-fa8936d93427",
        "name": "Production Frontend Key",
        "algorithm": "token-bucket",
        "maxRequests": 100,
        "windowSizeMs": 60000,
        "burstCapacity": 20,
        "refillRate": 1.67,
        "status": "active"
      },
      "rawKey": "sntnl_e2a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5"
    },
    "timestamp": "2026-07-03T12:05:00.000Z"
  }
  ```

### 4. Fetch Key Usage Stats
* **Endpoint**: `GET /api/v1/analytics/usage/:keyId`
* **Auth Required**: JWT
* **Query Parameters**:
  - `startDate` (ISO Date, Optional)
  - `endDate` (ISO Date, Optional)
* **Response (200 OK)**:
  ```json
  {
    "success": true,
    "data": {
      "totalRequests": 12450,
      "rateLimitedRequests": 142,
      "avgResponseTime": 42.5,
      "uniqueEndpoints": 3
    },
    "timestamp": "2026-07-03T12:10:00.000Z"
  }
  ```

---

## Gateway Protection Headers

Every response processed through the rate limiter includes standard response headers indicating your remaining quota and window resets:

```http
HTTP/1.1 200 OK
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 99
X-RateLimit-Reset: 1783085211
X-RateLimit-Policy: token-bucket
X-Request-ID: e6f49a21-948f-4318-9c4c-83b40d3f6d72
```

When rate-limited, Sentinel returns `429 Too Many Requests` with a JSON payload and sets `Retry-After` (in seconds):

```http
HTTP/1.1 429 Too Many Requests
Retry-After: 15
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 0
X-RateLimit-Reset: 1783085211
X-RateLimit-Policy: token-bucket
```

```json
{
  "success": false,
  "error": {
    "code": "RATE_LIMIT_EXCEEDED",
    "message": "Rate limit exceeded. Try again in 15 seconds.",
    "retryAfter": 15000,
    "limit": 100,
    "remaining": 0,
    "resetAt": "2026-07-03T13:26:51.000Z"
  },
  "timestamp": "2026-07-03T13:26:36.000Z"
}
```
