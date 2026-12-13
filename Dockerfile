# syntax=docker/dockerfile:1
FROM node:24-bookworm-slim AS base
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates openssl \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app

FROM base AS build
COPY package.json package-lock.json ./
COPY server/package.json server/package-lock.json ./server/
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund \
    && npm ci --prefix server --no-audit --no-fund
COPY index.html vite.config.ts tsconfig*.json postcss.config.js tailwind.config.js ./
COPY src ./src
COPY public ./public
COPY server/src ./server/src
COPY server/prisma ./server/prisma
COPY server/tsconfig.json ./server/
RUN npm run prisma:generate --prefix server \
    && VITE_API_URL=/api npm run build \
    && ./node_modules/.bin/tsc --project server/tsconfig.json \
    && npm prune --omit=dev --prefix server --no-audit --no-fund

FROM base AS runtime
ENV NODE_ENV=production PORT=10000 SERVE_FRONTEND=true
WORKDIR /app/server
COPY --from=build /app/dist /app/dist
COPY --from=build /app/server/package.json ./
COPY --from=build /app/server/node_modules ./node_modules
COPY --from=build /app/server/dist ./dist
COPY --from=build /app/server/prisma ./prisma
COPY docker-entrypoint.sh /usr/local/bin/swinesys-start
USER node
EXPOSE 10000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s \
    CMD node -e 'fetch("http://127.0.0.1:" + process.env.PORT + "/healthz").then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))'
CMD ["sh", "/usr/local/bin/swinesys-start"]
