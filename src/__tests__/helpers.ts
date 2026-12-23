import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createApp } from "../app";

/**
 * Starts the real application on a port the operating system picks, so the
 * tests exercise the HTTP layer rather than calling route functions directly.
 * Port 0 means no clash when the pipeline runs several jobs on one machine.
 */
export async function startTestServer(): Promise<{ baseUrl: string; close: () => Promise<void> }> {
  const server: Server = createApp().listen(0);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const { port } = server.address() as AddressInfo;

  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

export const postJson = (baseUrl: string, path: string, body: unknown) =>
  fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
