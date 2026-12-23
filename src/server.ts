import { config } from "./config";
import { createApp } from "./app";
import { logger } from "./logger";
import { seedStore } from "./store";

seedStore();

const server = createApp().listen(config.port, () => {
  logger.info(
    { port: config.port, student_name: config.studentName },
    `${config.serviceName} listening on port ${config.port}`,
  );
});

/**
 * Stop cleanly when Docker sends SIGTERM, so that in-flight requests finish
 * instead of being cut off. Without this, `docker compose down` would wait the
 * full ten second timeout and then kill the process.
 */
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.on(signal, () => {
    logger.info({ signal }, "Shutting down");
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 10_000).unref();
  });
}

process.on("unhandledRejection", (reason) => {
  logger.error({ reason }, "Unhandled promise rejection");
});
