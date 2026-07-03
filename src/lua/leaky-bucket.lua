-- leaky-bucket.lua
-- Leaky bucket rate limiter using a queue model.
--
-- Conceptually, requests enter a queue (bucket) that drains at a constant
-- rate (leakRate). If the queue is full, new requests are rejected.
--
-- Stores bucket state in a Redis hash with two fields:
--   - queue_size: current number of items in the queue (floating point)
--   - last_leak:  timestamp (ms) of the last leak calculation
--
-- KEYS[1] = rl:lb:{keyId}  (hash key)
-- ARGV[1] = capacity (number, max queue size / burstCapacity)
-- ARGV[2] = leakRate (number, requests drained per second = refillRate)
-- ARGV[3] = nowMs (number, current time in milliseconds)
--
-- Returns: {allowed (0/1), remaining, retryAfterMs}

local key = KEYS[1]
local capacity = tonumber(ARGV[1])
local leak_rate = tonumber(ARGV[2])
local now_ms = tonumber(ARGV[3])

-- Fetch current bucket state
local bucket = redis.call('HMGET', key, 'queue_size', 'last_leak')
local queue_size = tonumber(bucket[1])
local last_leak = tonumber(bucket[2])

-- Initialize on first access (empty queue)
if queue_size == nil or last_leak == nil then
    queue_size = 0
    last_leak = now_ms
end

-- Calculate how many requests have leaked out since the last check
local elapsed_ms = math.max(0, now_ms - last_leak)
local elapsed_seconds = elapsed_ms / 1000.0
local leaked = elapsed_seconds * leak_rate

-- Drain the queue
queue_size = math.max(0, queue_size - leaked)
last_leak = now_ms

if queue_size < capacity then
    -- Room in the queue – accept the request
    queue_size = queue_size + 1
    local remaining = math.max(0, math.floor(capacity - queue_size))

    -- Persist updated state
    redis.call('HMSET', key, 'queue_size', tostring(queue_size), 'last_leak', tostring(last_leak))
    -- TTL: time to fully drain + buffer, minimum 60 seconds
    local ttl_ms = math.max(60000, math.ceil((capacity / leak_rate) * 1000) + 10000)
    redis.call('PEXPIRE', key, ttl_ms)

    return {1, remaining, 0}
else
    -- Queue is full – reject the request
    -- retry_after = time for 1 slot to open = 1/leak_rate seconds
    local retry_after_ms = math.ceil((1 / leak_rate) * 1000)
    local remaining = 0

    -- Persist the leak calculation (queue may have shrunk even though it's still full)
    redis.call('HMSET', key, 'queue_size', tostring(queue_size), 'last_leak', tostring(last_leak))
    local ttl_ms = math.max(60000, math.ceil((capacity / leak_rate) * 1000) + 10000)
    redis.call('PEXPIRE', key, ttl_ms)

    return {0, remaining, retry_after_ms}
end
