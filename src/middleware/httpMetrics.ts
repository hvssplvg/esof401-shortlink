import type { NextFunction, Request, Response } from "express";
import { httpRequestDuration, httpRequestsTotal } from "../metrics";

/**
 * Times every request and records it against the Express route pattern.
 *
 * The route is only known once Express has matched the request, so the labels
 * are read inside the "finish" event rather than up front. Unmatched requests
 * are grouped under "unmatched" to keep the number of time series bounded.
 */
export function httpMetrics(req: Request, res: Response, next: NextFunction): void {
  const endTimer = httpRequestDuration.startTimer();

  res.on("finish", () => {
    const route = req.route?.path
      ? `${req.baseUrl}${req.route.path}`
      : res.statusCode === 404
        ? "unmatched"
        : req.path;
    const labels = {
      method: req.method,
      route,
      status_code: String(res.statusCode),
    };
    httpRequestsTotal.inc(labels);
    endTimer(labels);
  });

  next();
}
