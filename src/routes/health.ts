import { Router } from "express";
import { config } from "../config";
import { listLinks } from "../store";

export const healthRouter = Router();

const startedAt = Date.now();

/**
 * Liveness and readiness in one endpoint.
 *
 * Docker's HEALTHCHECK, the compose dependency conditions and the CI smoke
 * test all call this, and the student name and id are included so that a
 * screenshot of it is itself evidence of authorship.
 */
healthRouter.get("/health", (_req, res) => {
  res.json({
    status: "ok",
    service: config.serviceName,
    version: config.version,
    student: { name: config.studentName, id: config.studentId },
    uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
    links: listLinks().length,
    timestamp: new Date().toISOString(),
  });
});
