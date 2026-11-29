const { createClient } = require("redis");

const redis = createClient({
  url: process.env.REDIS_URL || "redis://127.0.0.1:6379",
  socket: {
    connectTimeout: 1500,
    reconnectStrategy: (retries) => (retries >= 3 ? false : Math.min(retries * 250, 1000)),
  },
});

redis.on("error", (error) => {
  if (redis.isOpen) console.warn("Redis connection warning:", error.message);
});

async function connectRedis() {
  if (redis.isOpen) return;
  await redis.connect();
}

async function getCached(key) {
  if (!redis.isReady) return null;
  try {
    const value = await redis.get(key);
    return value === null ? null : JSON.parse(value);
  } catch (error) {
    console.warn("Redis cache read failed:", error.message);
    return null;
  }
}

async function setCached(key, value, ttlSeconds = 30) {
  if (!redis.isReady) return;
  try {
    await redis.set(key, JSON.stringify(value), { EX: ttlSeconds });
  } catch (error) {
    console.warn("Redis cache write failed:", error.message);
  }
}

async function invalidatePlannerCache(userId) {
  if (!redis.isReady) return;
  const buckets = ["subjects", "assignments", "study-sessions", "attendance", "goals", "progress"];
  try {
    await redis.del(buckets.map((bucket) => `planner:${userId}:${bucket}`));
  } catch (error) {
    console.warn("Redis cache invalidation failed:", error.message);
  }
}

module.exports = { redis, connectRedis, getCached, setCached, invalidatePlannerCache };
