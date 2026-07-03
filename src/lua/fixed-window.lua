-- fixed-window.lua
-- Atomic fixed window counter rate limiter.
--
-- Key pattern: KEYS[1] = rl:fw:{keyId}:{windowId}
-- ARGV[1] = maxRequests (number)
-- ARGV[2] = windowSizeMs (number, milliseconds)
--
-- Returns: {allowed (0/1), remaining, retryAfterMs, currentCount}
--
-- The key is auto-expired after windowSizeMs so stale windows are
-- automatically cleaned up by Redis.

local key = KEYS[1]
local max_requests = tonumber(ARGV[1])
local window_ms = tonumber(ARGV[2])

-- Atomically increment the counter for this window
local current = redis.call('INCR', key)

-- Set expiry only on the first request in this window
if current == 1 then
    redis.call('PEXPIRE', key, window_ms)
end

-- Calculate remaining tokens (floor at 0)
local remaining = math.max(0, max_requests - current)

-- Check if the request exceeds the limit
if current > max_requests then
    -- Request denied – compute retry-after from TTL
    local ttl = redis.call('PTTL', key)
    -- Guard against edge cases where TTL is negative (key has no expiry or doesn't exist)
    if ttl < 0 then
        ttl = window_ms
    end
    return {0, remaining, ttl, current}
end

-- Request allowed
return {1, remaining, 0, current}
