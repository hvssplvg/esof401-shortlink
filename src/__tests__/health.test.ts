import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestServer } from "./helpers";
import { resetStore } from "../store";

describe("GET /health", () => {
  let baseUrl: string;
  let close: () => Promise<void>;

  beforeAll(async () => {
    resetStore();
    ({ baseUrl, close } = await startTestServer());
  });
  afterAll(() => close());

  it("reports that the service is up", async () => {
    const res = await fetch(`${baseUrl}/health`);
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.status).toBe("ok");
    expect(body.service).toBe("shortlink-service");
    expect(typeof body.uptimeSeconds).toBe("number");
  });

  it("includes the student identity used in screenshots", async () => {
    const body = await (await fetch(`${baseUrl}/health`)).json();
    expect(body.student.id).toBe("TEST-0001");
  });
});

describe("GET /metrics", () => {
  let baseUrl: string;
  let close: () => Promise<void>;

  beforeAll(async () => ({ baseUrl, close } = await startTestServer()));
  afterAll(() => close());

  it("exposes the counters Prometheus scrapes", async () => {
    await fetch(`${baseUrl}/health`);
    const text = await (await fetch(`${baseUrl}/metrics`)).text();

    expect(text).toContain("http_requests_total");
    expect(text).toContain("http_request_duration_seconds");
    // Default Node.js metrics are collected under the configured prefix.
    expect(text).toContain("shortlink_process_cpu_user_seconds_total");
  });
});
