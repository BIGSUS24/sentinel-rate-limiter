# Sentinel — Rate Limiting Algorithms

This document provides a deep dive into the mathematical models, implementation details, Redis data structures, and Big-O complexities of the five rate limiting algorithms implemented in Sentinel.

---

## Summary of Algorithms

| Algorithm | Redis Data Structure | Time Complexity (Time) | Space Complexity (Memory) | Burst Support | Best Used For |
|---|---|---|---|---|---|
| **Fixed Window** | `String` (Integer Counter) | $O(1)$ | $O(1)$ per window | No | General protection, low-memory limits |
| **Sliding Window Log** | `Sorted Set` (timestamps) | $O(\log N + M)$ | $O(N)$ requests | Yes | High precision limits, low concurrency |
| **Sliding Window Counter** | `Hash` (Current + Prev counters) | $O(1)$ | $O(1)$ per key | No | Smooth high-scale standard APIs |
| **Token Bucket** | `Hash` (Tokens, timestamp) | $O(1)$ | $O(1)$ per key | Yes | Burst-tolerant developer API paths |
| **Leaky Bucket** | `Hash` (Queue size, timestamp) | $O(1)$ | $O(1)$ per key | No | Smoothing egress, traffic shaping |

*$N$ = number of requests in the window, $M$ = number of expired elements.*

---

## 1. Fixed Window Counter

### Mathematical Model
Divides time into fixed-size windows (e.g., 1 minute). Each window has an independent counter. When a request arrives, the current window is computed, and the counter is incremented. If the counter exceeds the maximum allowed limit, requests are rejected until the window expires.

$$\text{Window ID} = \lfloor \frac{\text{Current Timestamp}}{\text{Window Size}} \rfloor$$

### Trade-offs
- **Pros**: Extremely low memory consumption ($O(1)$ space). Fast execution ($O(1)$ time).
- **Cons**: **Spike at boundary issue**. A client can send all their allowed quota at the very end of Window A and another quota at the start of Window B, resulting in $2 \times \text{Limit}$ requests within a single window-size duration.

### Redis Lua Script (`src/lua/fixed-window.lua`)
Increments the key. If the key was just created, sets its expiration (`PEXPIRE`) to the window duration.
```lua
local key = KEYS[1]
local max_requests = tonumber(ARGV[1])
local window_ms = tonumber(ARGV[2])

local current = redis.call('INCR', key)

if current == 1 then
    redis.call('PEXPIRE', key, window_ms)
end

local remaining = math.max(0, max_requests - current)

if current > max_requests then
    local ttl = redis.call('PTTL', key)
    if ttl < 0 then ttl = window_ms end
    return {0, remaining, ttl, current}
end

return {1, remaining, 0, current}
```

---

## 2. Sliding Window Log

### Mathematical Model
Maintains a log of timestamps for every single request processed. When a request arrives:
1. Delete all timestamps older than `now - windowSize`.
2. Count the remaining elements in the log.
3. If the count is less than the limit, add the current timestamp to the log and allow the request.
4. Else, deny.

### Trade-offs
- **Pros**: Highly accurate. Completely eliminates boundary spikes.
- **Cons**: High memory utilization ($O(N)$ space). Under high traffic, sorted set size grows, and clearing elements becomes expensive ($O(\log N + M)$ time).

### Redis Lua Script (`src/lua/sliding-window-log.lua`)
Uses a Redis Sorted Set (`ZSET`) where both the member and score are the request timestamp (plus a random suffix to ensure uniqueness).
```lua
local key = KEYS[1]
local max_requests = tonumber(ARGV[1])
local window_ms = tonumber(ARGV[2])
local now = tonumber(ARGV[3])
local request_id = ARGV[4] -- unique ID

local clear_before = now - window_ms

-- Remove old request logs
redis.call('ZREMRANGEBYSCORE', key, 0, clear_before)

-- Count requests in current window
local current_requests = redis.call('ZCARD', key)

if current_requests < max_requests then
    redis.call('ZADD', key, now, request_id)
    redis.call('PEXPIRE', key, window_ms * 2) -- keep key alive
    return {1, max_requests - current_requests - 1, 0, current_requests + 1}
else
    local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
    local retry_after = 0
    if #oldest > 0 then
        local oldest_time = tonumber(oldest[2])
        retry_after = math.max(0, math.floor(oldest_time + window_ms - now))
    end
    return {0, 0, retry_after, current_requests}
end
```

---

## 3. Sliding Window Counter

### Mathematical Model
A hybrid approach that estimates request counts without keeping a full timestamp log. It stores the request count of the *previous* window and the *current* window. When a request arrives, it estimates usage by calculating a weighted average of the two windows:

$$\text{Weight} = \frac{\text{Window End} - \text{Current Time}}{\text{Window Size}}$$

$$\text{Estimated Count} = (\text{Previous Window Count} \times \text{Weight}) + \text{Current Window Count}$$

If the estimated count is under the limit, the current window count is incremented.

### Trade-offs
- **Pros**: $O(1)$ memory and time complexity. Prevents boundary spikes without keeping logs.
- **Cons**: It is an approximation. Assumes traffic in the previous window was evenly distributed (though accuracy is $>99\%$ in practice).

### Redis Lua Script (`src/lua/sliding-window-counter.lua`)
```lua
local current_key = KEYS[1]
local prev_key = KEYS[2]
local max_requests = tonumber(ARGV[1])
local window_ms = tonumber(ARGV[2])
local now = tonumber(ARGV[3])

local current_count = tonumber(redis.call('GET', current_key) or "0")
local prev_count = tonumber(redis.call('GET', prev_key) or "0")

local window_elapsed = now % window_ms
local weight = (window_ms - window_elapsed) / window_ms
local estimated_count = math.floor(prev_count * weight + current_count)

if estimated_count >= max_requests then
    local retry_after = window_ms - window_elapsed
    return {0, 0, retry_after, estimated_count}
end

local new_count = redis.call('INCR', current_key)
if new_count == 1 then
    redis.call('PEXPIRE', current_key, window_ms * 2)
end

return {1, max_requests - estimated_count - 1, 0, estimated_count + 1}
```

---

## 4. Token Bucket

### Mathematical Model
A bucket is initialized with a maximum capacity $C$ of tokens. Tokens refill at a steady rate $r$ per second. When a request arrives, the algorithm tries to draw $k$ tokens (usually 1) from the bucket. If there are enough tokens, the request is allowed and tokens are deducted. Otherwise, the request is denied.
Instead of running a background cron job to refill tokens, Sentinel uses **lazy refilling** on request arrival:

$$\text{New Tokens} = \min(C, \text{Current Tokens} + (\Delta t \times r))$$

### Trade-offs
- **Pros**: Supports bursts up to bucket capacity. Highly memory efficient ($O(1)$ space).
- **Cons**: A burst can overwhelm downstream databases if the bucket capacity is set too high.

### Redis Lua Script (`src/lua/token-bucket.lua`)
Uses a Redis Hash to store `tokens` and `last_refill` timestamp.
```lua
local key = KEYS[1]
local capacity = tonumber(ARGV[1])
local refill_rate = tonumber(ARGV[2]) -- tokens per second
local now = tonumber(ARGV[3])         -- timestamp in ms
local requested = tonumber(ARGV[4] or "1")

local data = redis.call('HMGET', key, 'tokens', 'last_refill')
local tokens = tonumber(data[1])
local last_refill = tonumber(data[2])

if tokens == nil then
    tokens = capacity
    last_refill = now
else
    local elapsed = (now - last_refill) / 1000
    tokens = math.min(capacity, tokens + (elapsed * refill_rate))
end

if tokens >= requested then
    tokens = tokens - requested
    redis.call('HMSET', key, 'tokens', tokens, 'last_refill', now)
    redis.call('PEXPIRE', key, 600000) -- expire after 10m idle
    return {1, math.floor(tokens), 0}
else
    redis.call('HMSET', key, 'tokens', tokens, 'last_refill', now)
    local retry_after = math.ceil((requested - tokens) / refill_rate * 1000)
    return {0, math.floor(tokens), retry_after}
end
```

---

## 5. Leaky Bucket

### Mathematical Model
Similar to a water bucket with a small hole in the bottom. Water (requests) enters from the top and leaks (is processed) out the bottom at a constant, steady rate.
The bucket represents a FIFO buffer. If the bucket overflows (buffer is full), incoming requests are rejected.
Like the Token Bucket, this is implemented **lazily**:

$$\text{Leaked} = \text{Elapsed Time} \times \text{Leak Rate}$$

$$\text{Current Queue Size} = \max(0, \text{Queue Size} - \text{Leaked})$$

If $\text{Current Queue Size} < \text{Capacity}$, increment the queue size and allow. Else, deny.

### Trade-offs
- **Pros**: Smoothes out traffic spikes completely. Output rate is strictly constant. Great for protecting legacy systems that cannot handle bursts.
- **Cons**: Introduces latency since burst requests are delayed or placed in a queue.

### Redis Lua Script (`src/lua/leaky-bucket.lua`)
Uses a Redis Hash to store `queue_size` and `last_leak` timestamp.
```lua
local key = KEYS[1]
local capacity = tonumber(ARGV[1])
local leak_rate = tonumber(ARGV[2]) -- requests leaked per second
local now = tonumber(ARGV[3])        -- timestamp in ms

local data = redis.call('HMGET', key, 'queue_size', 'last_leak')
local queue_size = tonumber(data[1])
local last_leak = tonumber(data[2])

if queue_size == nil then
    queue_size = 0
    last_leak = now
else
    local elapsed = (now - last_leak) / 1000
    local leaked = elapsed * leak_rate
    queue_size = math.max(0, queue_size - leaked)
end

if queue_size < capacity then
    queue_size = queue_size + 1
    redis.call('HMSET', key, 'queue_size', queue_size, 'last_leak', now)
    redis.call('PEXPIRE', key, 600000) -- expire after 10m idle
    local remaining = math.max(0, capacity - queue_size)
    return {1, math.floor(remaining), 0}
else
    redis.call('HMSET', key, 'queue_size', queue_size, 'last_leak', now)
    -- Compute time until the queue leaks at least one slot
    local space_needed = queue_size - capacity + 1
    local retry_after = math.ceil(space_needed / leak_rate * 1000)
    return {0, 0, retry_after}
end
```
