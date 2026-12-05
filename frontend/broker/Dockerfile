FROM node:26.13.1-bookworm-slim AS deps
WORKDIR /app
RUN npm install -g pnpm@12.21.0

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY frontend/issuer/package.json frontend/issuer/
COPY frontend/broker/package.json frontend/broker/
COPY frontend/mts/package.json frontend/mts/
COPY contracts/package.json contracts/

FROM deps AS builder
RUN pnpm --filter broker... install --frozen-lockfile --ignore-scripts
COPY frontend/broker frontend/broker
COPY backend/broker/openapi.json backend/broker/
RUN pnpm --filter broker build

FROM nginx:1.28-alpine AS web
COPY frontend/broker/nginx.conf /etc/nginx/templates/default.conf.template
COPY --from=builder /app/frontend/broker/dist /usr/share/nginx/html
