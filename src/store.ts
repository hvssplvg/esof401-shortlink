import { randomInt } from "node:crypto";
import { linksTotal } from "./metrics";

export interface Link {
  code: string;
  url: string;
  createdAt: string;
  hits: number;
}

/**
 * An in-memory store. The assignment asks for a small application, and a
 * Map keeps the focus on deployment and observability rather than on a
 * database. Everything is lost when the container restarts, which is stated
 * in the README. Swapping this file for a Postgres or Redis client would not
 * change any other part of the application.
 */
const links = new Map<string, Link>();

const ALPHABET = "abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Six characters from an alphabet with no look-alike letters (no l, I, 0, O). */
export function generateCode(length = 6): string {
  let code = "";
  for (let i = 0; i < length; i++) code += ALPHABET[randomInt(ALPHABET.length)];
  return code;
}

export function createLink(url: string, alias?: string): Link {
  let code = alias ?? generateCode();
  if (!alias) {
    // On the rare chance of a collision, try again rather than overwrite.
    let attempts = 0;
    while (links.has(code) && attempts < 5) {
      code = generateCode();
      attempts++;
    }
  }
  const link: Link = { code, url, createdAt: new Date().toISOString(), hits: 0 };
  links.set(code, link);
  linksTotal.set(links.size);
  return link;
}

export const getLink = (code: string): Link | undefined => links.get(code);
export const hasLink = (code: string): boolean => links.has(code);
export const listLinks = (): Link[] =>
  [...links.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

export function deleteLink(code: string): boolean {
  const removed = links.delete(code);
  if (removed) linksTotal.set(links.size);
  return removed;
}

export function recordHit(code: string): void {
  const link = links.get(code);
  if (link) link.hits++;
}

export function resetStore(): void {
  links.clear();
  linksTotal.set(0);
}

/** Two links so that a fresh container has something to show immediately. */
export function seedStore(): void {
  createLink("https://grafana.com/docs/", "grafana");
  createLink("https://prometheus.io/docs/introduction/overview/", "prom");
}
