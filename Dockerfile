# syntax=docker/dockerfile:1

# ---------------------------------------------------------------------------
# Stage 1: build
# The compiler, the type definitions and the test runner are only needed to
# turn TypeScript into JavaScript. Keeping them in a separate stage means none
# of them reach the image that is shipped.
# ---------------------------------------------------------------------------
FROM node:22-alpine AS builder
WORKDIR /app

# package.json and package-lock.json are copied on their own first. Docker
# caches this layer, so "npm ci" is skipped on every rebuild where only the
# source changed, which is most of them.
COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json ./
COPY src ./src
RUN npm run build

# ---------------------------------------------------------------------------
# Stage 2: runtime
# Starts again from a clean base and takes only the compiled output and the
# production dependencies. The result is roughly 150 MB instead of 500 MB.
# ---------------------------------------------------------------------------
FROM node:22-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=builder /app/dist ./dist

# The node image ships a non-root "node" user. Running as root inside a
# container means a container escape starts with root on the host.
USER node

EXPOSE 3000

# Docker calls this itself. "depends_on: condition: service_healthy" in the
# compose file waits for it, so Prometheus never scrapes a starting process.
HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "dist/server.js"]
