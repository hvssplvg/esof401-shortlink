import type { NextFunction, Request, Response } from "express";
import { HttpError } from "../errors";

/**
 * Express 4 does not catch rejected promises, so every async route handler is
 * wrapped in this helper. Without it a failing await would hang the request
 * instead of returning 500.
 */
export const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction): void => {
    fn(req, res, next).catch(next);
  };

/** Anything that is not a route becomes a 404 in the same JSON shape. */
export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    error: { code: "not_found", message: `No route for ${req.method} ${req.path}`, requestId: req.id },
  });
}

/**
 * The single place that turns an error into a response. Expected errors
 * (HttpError) keep their message; anything else is a bug, so the client gets a
 * generic message while the full stack goes to the log at error level.
 */
export function errorHandler(err: Error, req: Request, res: Response, _next: NextFunction): void {
  const isExpected = err instanceof HttpError;
  const status = isExpected ? err.status : 500;

  if (!isExpected) {
    req.log.error({ err, stack: err.stack }, `Unhandled error on ${req.method} ${req.path}`);
  }

  res.status(status).json({
    error: {
      code: isExpected ? err.code : "internal_error",
      message: isExpected ? err.message : "Something went wrong on our side.",
      requestId: req.id,
    },
  });
}
