import { randomUUID } from "node:crypto";
import pinoHttp from "pino-http";
import { logger } from "../logger";

/**
 * Logs one line per request and gives every request an id.
 *
 * The id is returned in the x-request-id header and appears in every log line
 * for that request, so a user can report an id and the exact lines can be
 * found in Loki with {service="shortlink-service"} |= "<id>".
 *
 * customLogLevel is what produces the three levels the assignment asks for:
 * info for normal traffic, warn for 4xx (the caller made a mistake) and
 * error for 5xx (the service made a mistake).
 */
export const requestLogger = pinoHttp({
  logger,
  genReqId: (req, res) => {
    const existing = req.headers["x-request-id"];
    const id = typeof existing === "string" && existing.length > 0 ? existing : randomUUID();
    res.setHeader("x-request-id", id);
    return id;
  },
  customLogLevel: (_req, res, err) => {
    if (err || res.statusCode >= 500) return "error";
    if (res.statusCode >= 400) return "warn";
    return "info";
  },
  customSuccessMessage: (req, res) => `${req.method} ${req.url} ${res.statusCode}`,
  customErrorMessage: (req, res, err) => `${req.method} ${req.url} failed: ${err.message}`,
  // Trim the default serializers: full header dumps make the Loki panels
  // unreadable and can leak an Authorization header into the log store.
  serializers: {
    req: (req) => ({ method: req.method, url: req.url, remote: req.remoteAddress }),
    res: (res) => ({ statusCode: res.statusCode }),
  },
  autoLogging: {
    // /metrics is scraped every 15 seconds and would drown out real traffic.
    ignore: (req) => req.url === "/metrics",
  },
});
