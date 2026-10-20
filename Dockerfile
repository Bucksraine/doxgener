# Сборка для сервера (docker-compose.prod.yml). Один этап собирает всё, из него два образа:
#   api — сервер apps/api (при старте применяет миграции базы);
#   web — Caddy с собранными CRM (apps/web) и сайтом (apps/site), HTTPS и прокси к API.
FROM node:22-bookworm-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
RUN corepack enable
WORKDIR /repo

# Сначала только манифесты — слой с зависимостями переиспользуется, пока они не меняются.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY apps/site/package.json apps/site/
COPY packages/core/package.json packages/core/
COPY apps/api/prisma apps/api/prisma
RUN pnpm install --frozen-lockfile --filter "!@doxgener/desktop"

COPY . .
# Адреса для сайта вшиваются при сборке; DOMAIN приходит из .env на сервере.
ARG DOMAIN=doxgener.ru
ENV VITE_APP_URL=https://app.${DOMAIN} \
    VITE_DOWNLOAD_URL=https://${DOMAIN}/download/Doxgener-Setup.exe \
    VITE_CONTACT_EMAIL=hello@${DOMAIN}
RUN pnpm --filter @doxgener/api build \
 && pnpm --filter @doxgener/web build \
 && pnpm --filter @doxgener/site build

FROM build AS api
WORKDIR /repo/apps/api
ENV NODE_ENV=production
EXPOSE 3000
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/server.js"]

FROM caddy:2-alpine AS web
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /repo/apps/web/dist /srv/app
COPY --from=build /repo/apps/site/dist /srv/site
