const { redis } = require("../services/redisService");

const localWindows = new Map();

function apiRateLimit({ limit = 150, windowSeconds = 60 } = {}) {
  return async (req, res, next) => {
    const bucket = Math.floor(Date.now() / (windowSeconds * 1000));
    const key = `planner:rate:${req.ip}:${bucket}`;
    let count;

    try {
      if (redis.isReady) {
        count = await redis.incr(key);
        if (count === 1) await redis.expire(key, windowSeconds);
      } else {
        const localKey = `${req.ip}:${bucket}`;
        count = (localWindows.get(localKey) || 0) + 1;
        localWindows.set(localKey, count);
        if (localWindows.size > 5000) {
          for (const oldKey of localWindows.keys()) {
            if (!oldKey.endsWith(`:${bucket}`)) localWindows.delete(oldKey);
          }
        }
      }
    } catch (error) {
      console.warn("Rate limit store unavailable:", error.message);
      count = 1;
    }

    res.setHeader("RateLimit-Limit", limit);
    res.setHeader("RateLimit-Remaining", Math.max(0, limit - count));
    res.setHeader("RateLimit-Reset", (bucket + 1) * windowSeconds);
    if (count > limit) return res.status(429).json({ message: "Too many requests. Please try again shortly." });
    next();
  };
}

module.exports = apiRateLimit;
