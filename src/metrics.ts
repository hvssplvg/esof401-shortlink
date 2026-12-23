import client from "prom-client";
import { config } from "./config";

/**
 * All Prometheus metrics live in one registry that /metrics renders.
 */
export const registry = new client.Registry();

/**
 * Every metric carries the service name and the student id. The id is what
 * makes a Grafana screenshot evidence of authorship, and the service label is
 * what joins these metrics to the same label in the Loki logs.
 */
registry.setDefaultLabels({
  service: config.serviceName,
  student_id: config.studentId,
});

// Node.js runtime metrics: event loop lag, heap size, CPU, open handles.
client.collectDefaultMetrics({ register: registry, prefix: "shortlink_" });

/**
 * One counter and one histogram cover the three questions a dashboard asks:
 * how much traffic, how many failures, and how slow.
 *
 * The "route" label holds the Express route pattern ("/api/links/:code"), not
 * the requested path. Using the raw path would create a new time series for
 * every short code ever visited, which is the classic way to make Prometheus
 * run out of memory.
 */
export const httpRequestsTotal = new client.Counter({
  name: "http_requests_total",
  help: "Total number of HTTP requests handled, by method, route and status code.",
  labelNames: ["method", "route", "status_code"] as const,
  registers: [registry],
});

export const httpRequestDuration = new client.Histogram({
  name: "http_request_duration_seconds",
  help: "How long each HTTP request took, in seconds.",
  labelNames: ["method", "route", "status_code"] as const,
  // Buckets chosen for a small web API: most answers land under 100 ms, and
  // anything past 1 s is worth alerting on.
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
  registers: [registry],
});

export const linksTotal = new client.Gauge({
  name: "shortlink_links_total",
  help: "Number of short links currently stored.",
  registers: [registry],
});

export const redirectsTotal = new client.Counter({
  name: "shortlink_redirects_total",
  help: "Short link lookups, split into hits and misses.",
  labelNames: ["result"] as const,
  registers: [registry],
});
