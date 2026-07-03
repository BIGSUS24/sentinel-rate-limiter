-- sliding-window-counter.lua
-- Sliding window counter rate limiter.
--
-- Uses a weighted combination of the current and previous fixed window counts
-- to approximate a sliding window. This gives better accuracy than a pure fixed
-- window with lower memory usage than the sliding window log approach.
--
-- KEYS[1] = current window key:  rl:swc:{keyId}:{currentWindowId}
-- KEYS[2] = previous window key: rl:swc:{keyId}:{prevWindowId}
-- ARGV[1] = maxRequests (number)
-- ARGV[2] = windowSizeMs (number, milliseconds)
-- ARGV[3] = nowMs (number, current time in milliseconds)
--
-- Returns: {allowed (0/1), remaining, retryAfterMs, weightedCount (floored)}

local current_key = KEYS[1]
local prev_key = KEYS[2]
local max_requests = tonumber(ARGV[1])
local window_ms = tonumber(ARGV[2])
local now_ms = tonumber(ARGV[3])

-- Get existing counts (default to 0 if the keys don't exist)
local current_count = tonumber(redis.call('GET', current_key) or '0') or 0
local prev_count = tonumber(redis.call('GET', prev_key) or '0') or 0

-- Calculate weight for the previous window.
-- elapsed_in_window is how far we are into the current window.
-- weight represents how much of the previous window still overlaps
-- with our sliding window.
local elapsed_in_window = now_ms % window_ms
local weight = (window_ms - elapsed_in_window) / window_ms

-- Weighted count is the approximation of requests in the sliding window
local weighted_count = prev_count * weight + current_count

if weighted_count >= max_requests then
    -- Request denied
    -- Estimate retry-after: time until the weighted count would drop below max
    -- As time progresses, weight decreases, reducing the contribution of prev_count.
    -- If prev_count is 0, we must wait for the current window to expire.
    local retry_after = 0
    if prev_count > 0 then
        -- We need: prev_count * new_weight + current_count < max_requests
        -- new_weight = (window_ms - new_elapsed) / window_ms
        -- Solving for new_elapsed when weighted_count drops to max_requests - 1:
        -- This is an approximation; at worst, wait for the rest of the current window.
        retry_after = window_ms - elapsed_in_window
    else
        retry_after = window_ms - elapsed_in_window
    end
    if retry_after < 0 then
        retry_after = 0
    end
    local remaining = math.max(0, math.floor(max_requests - weighted_count))
    return {0, remaining, retry_after, math.floor(weighted_count)}
end

-- Request allowed – increment current window counter
redis.call('INCR', current_key)
-- Set expiry on current key: needs to live for 2 windows (current + next, so
-- the next window can still read it as the "previous" window).
redis.call('PEXPIRE', current_key, window_ms * 2)

-- Recompute remaining after the increment
weighted_count = weighted_count + 1
local remaining = math.max(0, math.floor(max_requests - weighted_count))

return {1, remaining, 0, math.floor(weighted_count)}
