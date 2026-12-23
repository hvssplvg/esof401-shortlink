# ShortLink

A small URL shortener, packaged with Docker, built and published by GitHub
Actions, monitored with Prometheus and Grafana, and logged to Grafana Loki.

Built for **ESOF401 Software Deployment and Maintenance**, final assignment:
*From Code to Production: Package, Deploy and Observe a Small Application*.

The application is deliberately small. The point of the project is everything
around it: how it is packaged, how it is built and shipped, and how you can
tell what it is doing once it runs.

---

## The tools

| Phase | Tool | Where its configuration lives |
| --- | --- | --- |
| Packaging | Docker Engine and Compose | `Dockerfile`, `docker-compose.yml` |
| Deployment (CI/CD) | GitHub Actions | `.github/workflows/ci.yml` |
| Monitoring | Prometheus and Grafana | `observability/prometheus/`, `observability/grafana/` |
| Logging (bonus, 4th phase) | Grafana Loki with Grafana Alloy | `observability/loki/`, `observability/alloy/` |

---

## Quick start

Requirements: Docker Engine 24 or newer with the Compose plugin, and about
2 GB of free memory. Node.js 22 is only needed to run the tests outside Docker.

```bash
git clone https://github.com/<your-username>/esof401-shortlink.git
cd esof401-shortlink

# Put your name and student number in, so they appear in the logs,
# in /health and on the Grafana dashboard.
cp .env.example .env
$EDITOR .env

docker compose up -d --build
```

Give it about thirty seconds, then open:

| What | Address | Sign in |
| --- | --- | --- |
| The application | <http://localhost:3000/health> | none |
| Raw metrics | <http://localhost:3000/metrics> | none |
| Grafana dashboard | <http://localhost:3001> | `admin` / `admin` (change in `.env`) |
| Prometheus | <http://localhost:9090> | none |
| Prometheus alerts | <http://localhost:9090/alerts> | none |
| Loki (API only) | <http://localhost:3100/ready> | none |
| Alloy | <http://localhost:12345> | none |

Grafana opens on the **ShortLink: service overview** dashboard. It is empty
until some traffic arrives, so:

```bash
npm install          # only the first time
npm run traffic      # 60 seconds of mixed traffic, including failures
```

Then watch the dashboard. To see the logging side, set **Log level** at the
top of the dashboard to `error` and look at the bottom panel.

Stop everything with `docker compose down`, or `docker compose down -v` to
delete the stored metrics, dashboards and logs as well.

---

## Using the API

```bash
# Create a short link
curl -X POST http://localhost:3000/api/links \
  -H 'content-type: application/json' \
  -d '{"url":"https://prometheus.io/docs/"}'
# -> {"code":"JEHcnB","url":"...","shortUrl":"http://localhost:3000/r/JEHcnB","hits":0}

# Follow it
curl -i http://localhost:3000/r/JEHcnB      # 302 to the target

# List them, read one, delete one
curl http://localhost:3000/api/links
curl http://localhost:3000/api/links/JEHcnB
curl -X DELETE http://localhost:3000/api/links/JEHcnB
```

| Method and path | What it does | Answers |
| --- | --- | --- |
| `POST /api/links` | Create a short link, optionally with an alias | 201, 400, 409 |
| `GET /api/links` | List every link, newest first | 200 |
| `GET /api/links/:code` | One link with its hit count | 200, 404 |
| `DELETE /api/links/:code` | Remove a link | 204, 404 |
| `GET /r/:code` | Follow a short link | 302, 404 |
| `GET /health` | Service status, version and student identity | 200 |
| `GET /metrics` | Prometheus exposition format | 200 |
| `GET /api/boom` | **Deliberate** failure, for demonstrating errors | 500 |

`/api/boom` exists on purpose. It is how the 5xx line on the dashboard, the
error level logs in Loki and the `HighErrorRate` alert are demonstrated.

Links are kept in memory, so they are lost when the container restarts. The
store is one small file (`src/store.ts`); swapping it for Postgres or Redis
would not change anything else.

---

## Working on it without Docker

```bash
npm install
npm run dev        # http://localhost:3000, readable coloured logs
npm test           # 17 tests
npm run typecheck
npm run build && npm start
```

---

## What the pipeline does

`.github/workflows/ci.yml` runs on every push and pull request to `main`:

1. **Build and test**: install from the lock file, check types, run the test
   suite, compile TypeScript, keep `dist/` as an artifact.
2. **End to end smoke test**: `docker compose up` the whole stack, wait for
   the health check, send real traffic through it, then ask Prometheus
   whether it recorded that traffic and ask Loki whether it received the
   logs. The job fails if either says no.
3. **Package and publish**: build the image with Buildx and push it to the
   GitHub Container Registry as
   `ghcr.io/<your-username>/esof401-shortlink:latest` and `:sha-<commit>`.
   Pull requests build the image but do not push it.

Publishing uses the `GITHUB_TOKEN` that Actions creates for each run. There is
no personal access token anywhere in the repository.

After the first successful run on `main`, the package appears under the
repository's **Packages**. It is private by default; make it public from the
package settings if you want `docker pull` to work without a login.

---

## How the parts fit together

```
  git push
     |
     v
 GitHub Actions ---- builds, tests, pushes image ----> ghcr.io
     |
     v
 docker compose up
     |
     +--> app (:3000)
     |      |  /metrics  <---- scraped every 15s ---- Prometheus (:9090)
     |      |                                              |
     |      |  JSON logs to stdout                         | queries
     |      v                                              v
     |   Docker log driver --> Alloy --> Loki (:3100) --> Grafana (:3001)
     |                        (:12345)
     v
  users
```

The application knows nothing about Prometheus, Loki or Grafana. It exposes
`/metrics` and writes JSON to stdout, which is all either side needs.

`docs/architecture.png` is the full diagram.

---

## Repository layout

```
.
├── src/                      application source
│   ├── app.ts                Express app factory (middleware order matters)
│   ├── server.ts             entry point, graceful shutdown
│   ├── config.ts             every setting, read from the environment
│   ├── logger.ts             pino, JSON to stdout
│   ├── metrics.ts            the Prometheus registry and the four metrics
│   ├── store.ts              in-memory link store
│   ├── middleware/           metrics, request logging, error handling
│   ├── routes/               health, links
│   └── __tests__/            17 tests
├── observability/
│   ├── prometheus/           prometheus.yml, alerts.yml
│   ├── grafana/              provisioned data sources and the dashboard JSON
│   ├── loki/                 loki-config.yml
│   └── alloy/                config.alloy
├── scripts/traffic.ts        traffic generator for demonstrations
├── .github/workflows/ci.yml  the pipeline
├── Dockerfile                multi stage build
├── docker-compose.yml        the five services
└── docs/architecture.png
```

---

## Secrets

No password, token or key is committed. `.env` is in `.gitignore`;
`.env.example` shows which values are needed. The pipeline uses the
automatically provided `GITHUB_TOKEN`. The Grafana password comes from `.env`
and should be changed before the stack is exposed to anything.

---

## Known limits

- Links live in memory and are lost on restart.
- Alloy reads the Docker socket. It is mounted read only, but anything that
  can reach that socket effectively controls the Docker daemon. A production
  setup would read the log files directly or use a socket proxy.
- The alert rules are evaluated by Prometheus and are visible on its Alerts
  page, but there is no Alertmanager, so nothing is delivered anywhere.
- Image tags are pinned to specific versions. If a tag has been withdrawn,
  raise it in `docker-compose.yml`.

---

## Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| `port is already allocated` | Something else uses 3000, 3001, 9090, 3100 or 12345. Change the left hand side of the port mapping in `docker-compose.yml`. |
| Dashboard panels say "No data" | No traffic yet. Run `npm run traffic`. Metrics need up to 15 seconds to be scraped. |
| Prometheus target is DOWN | `docker compose logs app`. The target is `app:3000`, the compose service name, not `localhost`. |
| Logs panel is empty | `docker compose logs alloy`. Usually the Docker socket is not readable; on SELinux systems add `:z` to that mount. |
| Loki will not start | Delete its volume: `docker compose down -v`. A half written index from an interrupted first start is the usual cause. |
| Compose says `.env` not found | It is optional. Every value has a default. Copy `.env.example` to `.env` to set your own. |
