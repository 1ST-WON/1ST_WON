FROM node:26.13.1-bookworm-slim AS build
WORKDIR /app
RUN npm install -g pnpm@12.21.0

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY frontend/issuer/package.json frontend/issuer/
COPY frontend/broker/package.json frontend/broker/
COPY frontend/mts/package.json frontend/mts/
COPY contracts/package.json contracts/
RUN pnpm --filter issuer... install --frozen-lockfile --ignore-scripts

COPY frontend/issuer frontend/issuer
COPY backend/issuer/openapi.json backend/issuer/
ARG VITE_ISSUER_API_BASE_URL=/issuer
RUN pnpm --filter issuer build

FROM scratch
COPY --from=build /app/frontend/issuer/dist /dist
