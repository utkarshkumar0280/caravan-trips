# Build from the frontend/ folder:
#   docker build -f apps/web/Dockerfile .
FROM node:22-alpine AS build
WORKDIR /src
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
COPY tools/api-types/package.json tools/api-types/
RUN pnpm install --frozen-lockfile
COPY apps/web apps/web
# "/" means the API is on the same origin; nginx forwards /api to it.
ARG VITE_API_BASE_URL=/
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
RUN pnpm --filter @caravan/web build

FROM nginx:1.29-alpine
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /src/apps/web/dist /usr/share/nginx/html
EXPOSE 80
