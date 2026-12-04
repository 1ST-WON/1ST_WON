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
RUN pnpm --filter broker build

FROM deps AS portal-api
ENV NODE_ENV=production PORTAL_API_HOST=0.0.0.0
RUN pnpm --filter broker... install --prod --frozen-lockfile --ignore-scripts
COPY --chown=node:node frontend/broker/server frontend/broker/server
COPY --chown=node:node frontend/broker/src frontend/broker/src
COPY --chown=node:node frontend/broker/tsconfig.json frontend/broker/
WORKDIR /app/frontend/broker
USER node
EXPOSE 3102
CMD ["node", "--import", "tsx", "server/start.ts"]

FROM nginx:1.28-alpine AS web
COPY frontend/broker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/frontend/broker/dist /usr/share/nginx/html
