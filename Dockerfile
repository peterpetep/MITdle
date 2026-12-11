# syntax=docker/dockerfile:1
# MITdle: one image for the app (API + client) and the worker (§11.1).

FROM node:22-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM deps AS build
COPY . .
# Server mode: the client calls the API on its own origin and is served at /.
ENV VITE_API_URL=/ VITE_BASE=/
RUN npm run build && npm run build:server

FROM node:22-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production PORT=8080
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY --from=build /app/server/dist ./server/dist
COPY --from=build /app/server/drizzle ./server/drizzle
COPY --from=build /app/public/data ./public/data
COPY server/start.sh ./server/start.sh
USER node
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://localhost:8080/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# MITDLE_ROLE=app (default) | worker | all; see server/start.sh.
CMD ["server/start.sh"]
