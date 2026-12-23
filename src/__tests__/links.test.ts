import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { postJson, startTestServer } from "./helpers";
import { resetStore } from "../store";

describe("the short link API", () => {
  let baseUrl: string;
  let close: () => Promise<void>;

  beforeAll(async () => ({ baseUrl, close } = await startTestServer()));
  afterAll(() => close());
  beforeEach(() => resetStore());

  it("creates a link and returns the short URL for it", async () => {
    const res = await postJson(baseUrl, "/api/links", { url: "https://example.com/a/long/path" });
    expect(res.status).toBe(201);

    const body = await res.json();
    expect(body.url).toBe("https://example.com/a/long/path");
    expect(body.code).toMatch(/^[A-Za-z0-9]{6}$/);
    expect(body.shortUrl).toBe(`http://localhost:3000/r/${body.code}`);
    expect(body.hits).toBe(0);
  });

  it("accepts a custom alias", async () => {
    const body = await (await postJson(baseUrl, "/api/links", { url: "https://example.com", alias: "my-link" })).json();
    expect(body.code).toBe("my-link");
  });

  it("rejects a value that is not a URL", async () => {
    const res = await postJson(baseUrl, "/api/links", { url: "not a url" });
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("url_invalid");
  });

  it("rejects a scheme other than http or https", async () => {
    const res = await postJson(baseUrl, "/api/links", { url: "ftp://example.com/file.zip" });
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("url_scheme");
  });

  it("rejects a request with no url at all", async () => {
    const res = await postJson(baseUrl, "/api/links", {});
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("url_required");
  });

  it("refuses an alias that is already taken", async () => {
    await postJson(baseUrl, "/api/links", { url: "https://example.com", alias: "taken" });
    const res = await postJson(baseUrl, "/api/links", { url: "https://example.org", alias: "taken" });
    expect(res.status).toBe(409);
  });

  it("refuses an alias that would shadow a real route", async () => {
    const res = await postJson(baseUrl, "/api/links", { url: "https://example.com", alias: "health" });
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("alias_reserved");
  });

  it("lists the links that have been created", async () => {
    await postJson(baseUrl, "/api/links", { url: "https://example.com/one" });
    await postJson(baseUrl, "/api/links", { url: "https://example.com/two" });

    const body = await (await fetch(`${baseUrl}/api/links`)).json();
    expect(body.count).toBe(2);
    expect(body.items).toHaveLength(2);
  });

  it("answers 404 for a code that does not exist", async () => {
    const res = await fetch(`${baseUrl}/api/links/nope12`);
    expect(res.status).toBe(404);
    expect((await res.json()).error.code).toBe("not_found");
  });

  it("deletes a link and then cannot find it", async () => {
    const { code } = await (await postJson(baseUrl, "/api/links", { url: "https://example.com" })).json();

    expect((await fetch(`${baseUrl}/api/links/${code}`, { method: "DELETE" })).status).toBe(204);
    expect((await fetch(`${baseUrl}/api/links/${code}`)).status).toBe(404);
  });

  it("redirects to the target and counts the hit", async () => {
    const { code } = await (await postJson(baseUrl, "/api/links", { url: "https://example.com/target" })).json();

    const res = await fetch(`${baseUrl}/r/${code}`, { redirect: "manual" });
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("https://example.com/target");

    const after = await (await fetch(`${baseUrl}/api/links/${code}`)).json();
    expect(after.hits).toBe(1);
  });

  it("answers 404 when following an unknown code", async () => {
    const res = await fetch(`${baseUrl}/r/missing`, { redirect: "manual" });
    expect(res.status).toBe(404);
  });

  it("returns a request id that the logs can be searched by", async () => {
    const res = await fetch(`${baseUrl}/health`);
    expect(res.headers.get("x-request-id")).toBeTruthy();
  });

  it("turns an unexpected error into a 500 without leaking the stack", async () => {
    const res = await fetch(`${baseUrl}/api/boom`);
    expect(res.status).toBe(500);

    const body = await res.json();
    expect(body.error.code).toBe("internal_error");
    expect(JSON.stringify(body)).not.toContain("Deliberate failure");
  });
});
