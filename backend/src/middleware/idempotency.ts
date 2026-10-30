import { Request, Response, NextFunction } from "express";
import { logger } from "../logger/index.js";

interface CachedResponse {
  statusCode: number;
  body: unknown;
  timestamp: number;
}

// In-memory cache for idempotency keys (TTL: 60 seconds)
const idempotencyCache = new Map<string, CachedResponse>();

const TTL_MS = 60 * 1000;

// Periodic cleanup of expired keys
setInterval(() => {
  const now = Date.now();
  for (const [key, val] of idempotencyCache.entries()) {
    if (now - val.timestamp > TTL_MS) {
      idempotencyCache.delete(key);
    }
  }
}, 30 * 1000);

export function idempotencyMiddleware(req: Request, res: Response, next: NextFunction): void {
  // Idempotency applies to state-mutating requests (POST, PATCH)
  if (req.method !== "POST" && req.method !== "PATCH") {
    return next();
  }

  const key = (req.headers["x-idempotency-key"] as string) || req.body?.idempotencyKey;

  if (!key) {
    // If no key provided, proceed normally
    return next();
  }

  const cached = idempotencyCache.get(key);
  if (cached) {
    logger.info({ idempotencyKey: key }, "Intercepted duplicate request via idempotency key");
    res.status(cached.statusCode).json(cached.body);
    return;
  }

  // Intercept response to store in cache
  const originalJson = res.json.bind(res);
  res.json = (body: unknown) => {
    if (res.statusCode >= 200 && res.statusCode < 300) {
      idempotencyCache.set(key, {
        statusCode: res.statusCode,
        body,
        timestamp: Date.now(),
      });
    }
    return originalJson(body);
  };

  next();
}
