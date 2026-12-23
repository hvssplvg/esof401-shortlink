import { Router } from "express";
import { config } from "../config";
import { badRequest, conflict, notFound } from "../errors";
import { redirectsTotal } from "../metrics";
import { asyncHandler } from "../middleware/errorHandler";
import { createLink, deleteLink, getLink, hasLink, listLinks, recordHit } from "../store";
import type { Link } from "../store";

export const linksRouter = Router();

const ALIAS_PATTERN = /^[A-Za-z0-9_-]{3,32}$/;
/** Words that would collide with a real route if used as an alias. */
const RESERVED = new Set(["api", "health", "metrics", "r"]);

const present = (link: Link) => ({
  code: link.code,
  url: link.url,
  shortUrl: `${config.publicBaseUrl}/r/${link.code}`,
  createdAt: link.createdAt,
  hits: link.hits,
});

/**
 * Validation lives in one function so that the rules are easy to find and the
 * error codes stay consistent. Each rejection is a 400 or 409, which the
 * request logger records at warn level: those are the lines the Loki panel
 * shows when demonstrating log filtering.
 */
function validateCreate(body: unknown): { url: string; alias?: string } {
  if (typeof body !== "object" || body === null) {
    throw badRequest("invalid_body", "Send a JSON object with a url field.");
  }
  const { url, alias } = body as Record<string, unknown>;

  if (typeof url !== "string" || url.trim() === "") {
    throw badRequest("url_required", "A url field is required.");
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw badRequest("url_invalid", `"${url}" is not a valid URL.`);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw badRequest("url_scheme", "Only http and https URLs can be shortened.");
  }

  if (alias === undefined) return { url: parsed.toString() };

  if (typeof alias !== "string" || !ALIAS_PATTERN.test(alias)) {
    throw badRequest(
      "alias_invalid",
      "An alias must be 3 to 32 characters: letters, digits, hyphen or underscore.",
    );
  }
  if (RESERVED.has(alias.toLowerCase())) {
    throw badRequest("alias_reserved", `"${alias}" is reserved by the service.`);
  }
  if (hasLink(alias)) {
    throw conflict(`The alias "${alias}" is already in use.`);
  }
  return { url: parsed.toString(), alias };
}

/** 1. Create a short link. */
linksRouter.post("/api/links", (req, res) => {
  const { url, alias } = validateCreate(req.body);
  const link = createLink(url, alias);
  req.log.info({ code: link.code, target: link.url }, "Short link created");
  res.status(201).json(present(link));
});

/** 2. List every short link, newest first. */
linksRouter.get("/api/links", (_req, res) => {
  const items = listLinks().map(present);
  res.json({ count: items.length, items });
});

/** 3. Read one short link with its hit count. */
linksRouter.get("/api/links/:code", (req, res) => {
  const link = getLink(req.params.code);
  if (!link) throw notFound(`No link with code "${req.params.code}".`);
  res.json(present(link));
});

/** 4. Delete a short link. */
linksRouter.delete("/api/links/:code", (req, res) => {
  if (!deleteLink(req.params.code)) {
    throw notFound(`No link with code "${req.params.code}".`);
  }
  req.log.info({ code: req.params.code }, "Short link deleted");
  res.status(204).end();
});

/**
 * 5. Follow a short link.
 *
 * Both outcomes are counted separately: a rising miss rate usually means a
 * link was deleted while it was still being shared, which is exactly the kind
 * of thing the dashboard should make visible.
 */
linksRouter.get(
  "/r/:code",
  asyncHandler(async (req, res) => {
    const link = getLink(req.params.code);

    if (!link) {
      redirectsTotal.inc({ result: "miss" });
      req.log.warn({ code: req.params.code }, "Redirect requested for unknown code");
      throw notFound(`No link with code "${req.params.code}".`);
    }

    // A small delay stands in for the database lookup a real service would do,
    // so the latency histogram and its p95 panel have something to show.
    await new Promise((resolve) => setTimeout(resolve, 5 + Math.random() * 45));

    recordHit(link.code);
    redirectsTotal.inc({ result: "hit" });
    req.log.info({ code: link.code, hits: link.hits }, "Redirecting to target URL");
    res.redirect(302, link.url);
  }),
);

/**
 * A deliberate failure, used when demonstrating the stack: it produces a 500,
 * an error log line with a stack trace, and the error rate that the Grafana
 * alert rule fires on. It is documented in the README rather than hidden.
 */
linksRouter.get("/api/boom", () => {
  throw new Error("Deliberate failure from /api/boom, used to demonstrate error handling");
});
