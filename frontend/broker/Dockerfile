FROM node:26.13.1-bookworm-slim AS build
WORKDIR /app
RUN npm install -g pnpm@12.21.0

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY frontend/issuer/package.json frontend/issuer/
COPY frontend/broker/package.json frontend/broker/
COPY frontend/mts/package.json frontend/mts/
COPY contracts/package.json contracts/
RUN pnpm --filter broker... install --frozen-lockfile --ignore-scripts

COPY frontend/broker frontend/broker
COPY backend/broker/openapi.json backend/broker/
ARG VITE_BROKER_API_BASE_URL=/broker
RUN pnpm --filter broker build --base /broker/

FROM scratch
COPY --from=build /app/frontend/broker/dist /dist
