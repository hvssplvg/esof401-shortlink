import express from "express";
import type { Express } from "express";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler";
import { httpMetrics } from "./middleware/httpMetrics";
import { requestLogger } from "./middleware/requestLogger";
import { registry } from "./metrics";
import { healthRouter } from "./routes/health";
import { linksRouter } from "./routes/links";

/**
 * Builds the Express application.
 *
 * It is a factory rather than a module level app so that the tests can create
 * a fresh instance without starting a long running server on a fixed port.
 *
 * Middleware order matters: metrics first so that every request is timed,
 * then the request logger so that every log line carries a request id, then
 * the routes, and the error handler last.
 */
export function createApp(): Express {
  const app = express();

  app.disable("x-powered-by");
  app.use(express.json({ limit: "16kb" }));
  app.use(httpMetrics);
  app.use(requestLogger);

  app.use(healthRouter);
  app.use(linksRouter);

  // Prometheus scrapes this every 15 seconds. It is deliberately outside the
  // request logger's own logging, see autoLogging.ignore.
  app.get("/metrics", async (_req, res) => {
    res.set("Content-Type", registry.contentType);
    res.send(await registry.metrics());
  });

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
