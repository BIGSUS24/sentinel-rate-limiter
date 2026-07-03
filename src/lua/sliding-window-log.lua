-- sliding-window-log.lua
-- Sliding window log rate limiter using a Redis sorted set.
--
-- Each request is stored as a unique member with its timestamp as the score.
-- On every call, entries older than the window are pruned via ZREMRANGEBYSCORE.
-- This gives an exact sliding window count at the cost of higher memory usage.
--
-- Key pattern: KEYS[1] = rl:swl:{keyId}
-- ARGV[1] = maxRequests (number)
-- ARGV[2] = windowSizeMs (number, milliseconds)
-- ARGV[3] = nowMs (number, current time in milliseconds)
-- ARGV[4] = uniqueRequestId (string, globally unique per request)
--
-- Returns: {allowed (0/1), remaining, retryAfterMs, currentCount}

local key = KEYS[1]
local max_requests = tonumber(ARGV[1])
local window_ms = tonumber(ARGV[2])
local now_ms = tonumber(ARGV[3])
local request_id = ARGV[4]

-- Remove all entries outside the current sliding window
local window_start = now_ms - window_ms
redis.call('ZREMRANGEBYSCORE', key, '-inf', window_start)

-- Count how many requests are currently in the window
local current_count = redis.call('ZCARD', key)

if current_count >= max_requests then
    -- Request denied
    -- retryAfter = time until the oldest entry in the set expires out of the window
    local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
    local retry_after = 0
    if #oldest >= 2 then
        local oldest_score = tonumber(oldest[2])
        -- The oldest entry will leave the window at oldest_score + windowMs
        retry_after = (oldest_score + window_ms) - now_ms
        if retry_after < 0 then
            retry_after = 0
        end
    end
    local remaining = 0
    return {0, remaining, retry_after, current_count}
end

-- Request allowed – add to the sorted set
redis.call('ZADD', key, now_ms, request_id)
current_count = current_count + 1

-- Set expiry on the key so it doesn't live forever if traffic stops
redis.call('PEXPIRE', key, window_ms)

local remaining = math.max(0, max_requests - current_count)
return {1, remaining, 0, current_count}
