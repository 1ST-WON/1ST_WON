FROM node:26.13.1-bookworm-slim AS build
WORKDIR /app
RUN npm install -g pnpm@12.21.0

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY frontend/issuer/package.json frontend/issuer/
COPY frontend/broker/package.json frontend/broker/
COPY frontend/mts/package.json frontend/mts/
COPY contracts/package.json contracts/
RUN pnpm --filter mts... install --frozen-lockfile --ignore-scripts

COPY frontend/mts frontend/mts
COPY backend/mts/openapi.json backend/mts/
ARG VITE_MTS_API_BASE_URL=/mts
ARG VITE_MTS_PUBLIC_SHOWCASE_PINS=false
RUN pnpm --filter mts build

FROM scratch
COPY --from=build /app/frontend/mts/dist /dist
