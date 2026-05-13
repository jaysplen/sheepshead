FROM node:22-slim AS builder

WORKDIR /app

RUN corepack enable

COPY package.json pnpm-workspace.yaml tsconfig.base.json ./
COPY packages ./packages

RUN pnpm install --ignore-scripts
RUN pnpm -F @sheepshead/frontend run build

FROM nginx:alpine

COPY infra/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/packages/frontend/dist /usr/share/nginx/html

EXPOSE 80
