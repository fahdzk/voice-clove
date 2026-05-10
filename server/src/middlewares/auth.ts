import type { Request, Response, NextFunction } from "express";

export const IS_PRODUCTION = process.env.NODE_ENV === "production";

/**
 * Auth has been disabled — the app is publicly accessible.
 * This middleware is kept as a no-op so existing route mounts don't have to change.
 */
export function requireAuth(_req: Request, _res: Response, next: NextFunction): void {
  next();
}
