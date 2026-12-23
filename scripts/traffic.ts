/**
 * Generates realistic traffic against a running service so that the
 * dashboards, the alert rules and the log panels have something to show.
 *
 *   npm run traffic                  (60 seconds against localhost:3000)
 *   npm run traffic -- --seconds 180 --rps 8 --error-rate 0.15
 *
 * Deliberately produces a mix: successful creations and redirects, client
 * mistakes (400 and 404) and server errors (500 from /api/boom).
 */
const args = process.argv.slice(2);
const arg = (name: string, fallback: number): number => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? Number(args[i + 1]) : fallback;
};

const BASE = process.env.TARGET_URL ?? "http://localhost:3000";
const SECONDS = arg("seconds", 60);
const RPS = arg("rps", 5);
const ERROR_RATE = arg("error-rate", 0.12);

const codes: string[] = [];
const tally: Record<string, number> = {};
const count = (what: string) => (tally[what] = (tally[what] ?? 0) + 1);

const pick = <T,>(items: T[]): T => items[Math.floor(Math.random() * items.length)];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const TARGETS = [
  "https://grafana.com/docs/loki/latest/",
  "https://prometheus.io/docs/practices/naming/",
  "https://docs.docker.com/compose/",
  "https://docs.github.com/actions",
  "https://nodejs.org/en/docs",
];

async function createLink(): Promise<void> {
  const res = await fetch(`${BASE}/api/links`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ url: `${pick(TARGETS)}?v=${Date.now()}` }),
  });
  count(`POST /api/links ${res.status}`);
  if (res.ok) {
    const { code } = (await res.json()) as { code: string };
    codes.push(code);
    if (codes.length > 50) codes.shift();
  }
}

async function oneRequest(): Promise<void> {
  const roll = Math.random();

  if (roll < ERROR_RATE) {
    // Something goes wrong: a bad payload, a dead link, or a crash.
    const kind = pick(["bad-url", "missing-code", "boom"]);
    if (kind === "bad-url") {
      const res = await fetch(`${BASE}/api/links`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: "definitely not a url" }),
      });
      count(`POST /api/links ${res.status}`);
    } else if (kind === "missing-code") {
      const res = await fetch(`${BASE}/r/gone${Math.floor(Math.random() * 99)}`, { redirect: "manual" });
      count(`GET /r/:code ${res.status}`);
    } else {
      const res = await fetch(`${BASE}/api/boom`);
      count(`GET /api/boom ${res.status}`);
    }
    return;
  }

  if (roll < ERROR_RATE + 0.2 || codes.length === 0) {
    await createLink();
    return;
  }

  if (roll < ERROR_RATE + 0.3) {
    const res = await fetch(`${BASE}/api/links`);
    count(`GET /api/links ${res.status}`);
    return;
  }

  const res = await fetch(`${BASE}/r/${pick(codes)}`, { redirect: "manual" });
  count(`GET /r/:code ${res.status}`);
}

async function main(): Promise<void> {
  const health = await fetch(`${BASE}/health`).catch(() => null);
  if (!health?.ok) {
    console.error(`Cannot reach ${BASE}. Start the stack first: docker compose up -d`);
    process.exit(1);
  }
  const { student } = (await health.json()) as { student: { name: string; id: string } };

  console.log(`Sending about ${RPS} requests per second to ${BASE} for ${SECONDS} seconds.`);
  console.log(`Service reports student ${student.name} (${student.id}).`);
  console.log("Watch http://localhost:3001 while this runs.\n");

  const until = Date.now() + SECONDS * 1000;
  while (Date.now() < until) {
    await Promise.all(Array.from({ length: RPS }, () => oneRequest().catch(() => count("network error"))));
    await sleep(1000);
    process.stdout.write(`\r${Math.ceil((until - Date.now()) / 1000)} seconds left   `);
  }

  console.log("\n\nWhat was sent:");
  for (const [what, n] of Object.entries(tally).sort((a, b) => b[1] - a[1])) {
    console.log(`  ${String(n).padStart(5)}  ${what}`);
  }
  console.log("\nNow look at the Grafana dashboard, then filter the logs panel to level=error.");
}

void main();
