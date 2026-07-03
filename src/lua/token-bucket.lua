-- token-bucket.lua
-- Token bucket rate limiter with lazy refill.
--
-- Stores bucket state in a Redis hash with two fields:
--   - tokens:      current number of available tokens (floating point)
--   - last_refill: timestamp (ms) of the last refill calculation
--
-- On each call, tokens are refilled based on elapsed time since the last
-- refill, capped at the bucket capacity. Then the requested number of
-- tokens is consumed if available.
--
-- KEYS[1] = rl:tb:{keyId}  (hash key)
-- ARGV[1] = capacity (number, burstCapacity / max tokens)
-- ARGV[2] = refillRate (number, tokens per second)
-- ARGV[3] = nowMs (number, current time in milliseconds)
-- ARGV[4] = requested (number, tokens to consume, usually 1)
--
-- Returns: {allowed (0/1), remaining, retryAfterMs}

local key = KEYS[1]
local capacity = tonumber(ARGV[1])
local refill_rate = tonumber(ARGV[2])
local now_ms = tonumber(ARGV[3])
local requested = tonumber(ARGV[4])

-- Fetch current bucket state
local bucket = redis.call('HMGET', key, 'tokens', 'last_refill')
local tokens = tonumber(bucket[1])
local last_refill = tonumber(bucket[2])

-- Initialize bucket on first access
if tokens == nil or last_refill == nil then
    tokens = capacity
    last_refill = now_ms
end

-- Calculate tokens to add based on elapsed time
local elapsed_ms = math.max(0, now_ms - last_refill)
local elapsed_seconds = elapsed_ms / 1000.0
local refill = elapsed_seconds * refill_rate

-- Add refilled tokens, cap at capacity
tokens = math.min(capacity, tokens + refill)
last_refill = now_ms

if tokens >= requested then
    -- Consume tokens
    tokens = tokens - requested
    local remaining = math.floor(tokens)

    -- Persist updated state
    redis.call('HMSET', key, 'tokens', tostring(tokens), 'last_refill', tostring(last_refill))
    -- Set a generous TTL so idle buckets are cleaned up.
    -- TTL = time to fully refill from 0 + a buffer, minimum 60 seconds.
    local ttl_ms = math.max(60000, math.ceil((capacity / refill_rate) * 1000) + 10000)
    redis.call('PEXPIRE', key, ttl_ms)

    return {1, remaining, 0}
else
    -- Not enough tokens – calculate how long until enough tokens accumulate
    local deficit = requested - tokens
    local retry_after_ms = math.ceil((deficit / refill_rate) * 1000)
    local remaining = 0

    -- Still persist the refill we computed (tokens may have increased even though
    -- we can't serve this request)
    redis.call('HMSET', key, 'tokens', tostring(tokens), 'last_refill', tostring(last_refill))
    local ttl_ms = math.max(60000, math.ceil((capacity / refill_rate) * 1000) + 10000)
    redis.call('PEXPIRE', key, ttl_ms)

    return {0, remaining, retry_after_ms}
end
