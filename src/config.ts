/**
 * Every setting the service needs, read once from the environment.
 *
 * Nothing secret is hard coded here: docker compose passes these values in
 * from the .env file, and the CI pipeline passes them in as GitHub secrets.
 */
export const config = {
  port: Number(process.env.PORT ?? 3000),
  logLevel: process.env.LOG_LEVEL ?? "info",
  logPretty: process.env.LOG_PRETTY === "1",
  publicBaseUrl: (process.env.PUBLIC_BASE_URL ?? "http://localhost:3000").replace(/\/+$/, ""),
  serviceName: "shortlink-service",
  version: process.env.APP_VERSION ?? "1.0.0",
  // Identity, so that the student is visible in logs, in /health and on the
  // Grafana dashboard. Section 4 of the assignment asks for this.
  studentName: process.env.STUDENT_NAME ?? "Unnamed student",
  studentId: process.env.STUDENT_ID ?? "00000000",
} as const;
