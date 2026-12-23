import pino from "pino";
import { config } from "./config";

/**
 * Structured logging.
 *
 * Pino writes one JSON object per line to stdout. Docker captures stdout,
 * Grafana Alloy reads it from the Docker socket and ships it to Loki, so the
 * application itself needs no knowledge of the logging stack.
 *
 * The level formatter is important: by default pino writes a numeric level
 * ("level": 30). Writing the word instead ("level": "info") lets Alloy turn
 * the field into a Loki label, which is what makes {level="error"} searchable.
 */
export const logger = pino({
  level: config.logLevel,
  formatters: {
    level: (label) => ({ level: label }),
  },
  base: {
    service: config.serviceName,
    version: config.version,
    student_id: config.studentId,
  },
  timestamp: pino.stdTimeFunctions.isoTime,
  ...(config.logPretty
    ? { transport: { target: "pino-pretty", options: { colorize: true, translateTime: "HH:MM:ss" } } }
    : {}),
});
