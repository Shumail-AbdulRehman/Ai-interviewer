import { randomUUID } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import type { AuthRequest } from "./auth.middleware.js";

export type RateRule = { name: string; limit: number; windowMs: number };
const MAX_BUCKETS = 20_000;

/** Process-local admission control. Do not treat it as a distributed quota. */
export function createWindowLimiter(clock: () => number = Date.now) {
  const buckets = new Map<string, { start: number; expiresAt: number; count: number }>();
  function check(key: string, rule: RateRule) {
    const now = clock();
    if (buckets.size > MAX_BUCKETS) for (const [id, value] of buckets) if (now >= value.expiresAt) buckets.delete(id);
    if (buckets.size > MAX_BUCKETS) buckets.delete(buckets.keys().next().value ?? "");
    const id = `${rule.name}:${key}`;
    const old = buckets.get(id);
    const bucket = !old || now >= old.expiresAt ? { start: now, expiresAt: now + rule.windowMs, count: 0 } : old;
    bucket.count += 1;
    buckets.set(id, bucket);
    return { allowed: bucket.count <= rule.limit, retryAfterSeconds: Math.max(1, Math.ceil((bucket.start + rule.windowMs - now) / 1000)) };
  }
  return { check };
}
const httpLimiter = createWindowLimiter();

export function userRateLimit(rule: RateRule) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user?.id) { res.status(401).json({ code: "UNAUTHORIZED", error: "Please sign in." }); return; }
    const result = httpLimiter.check(req.user.id, rule);
    if (!result.allowed) { res.setHeader("Retry-After", String(result.retryAfterSeconds)); res.status(429).json({ code: "RATE_LIMITED", error: "Too many requests. Please wait and try again." }); return; }
    next();
  };
}

export function requestContext(req: Request, res: Response, next: NextFunction) {
  const requestId = randomUUID();
  res.setHeader("X-Request-Id", requestId);
  const started = Date.now();
  res.on("finish", () => {
    const route = typeof req.route?.path === "string" ? `${req.baseUrl}${req.route.path}` : "unmatched";
    if (route.startsWith("/health/")) return;
    // Log route templates only; raw paths can contain join codes and resource IDs.
    const entry = { requestId, method: req.method, route, status: res.statusCode, durationMs: Date.now() - started };
    if (res.statusCode >= 500) console.error("http_request", entry);
    else console.info("http_request", entry);
  });
  next();
}

/** One limit for the whole server. There is none for a single network, because a class shares one internet connection. */
export function createWebSocketAdmission({ maxConnections = 200 }: { maxConnections?: number } = {}) {
  let total = 0;
  return {
    /** Gives a function that frees the place again, or null when the server is full. */
    admit() {
      if (total >= maxConnections) return null;
      total += 1;
      let released = false;
      return () => {
        if (released) return;
        released = true;
        total -= 1;
      };
    },
  };
}
