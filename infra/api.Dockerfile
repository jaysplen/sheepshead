FROM node:22-slim AS builder

WORKDIR /app

RUN corepack enable

COPY package.json pnpm-workspace.yaml tsconfig.base.json ./
COPY packages ./packages

RUN pnpm install --ignore-scripts
RUN pnpm -F @sheepshead/shared run build && \
    pnpm -F @sheepshead/engine run build && \
    pnpm -F @sheepshead/backend run build

FROM node:22-slim AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3001

COPY --from=builder /app/packages/backend/dist ./packages/backend/dist

EXPOSE 3001

CMD ["node", "packages/backend/dist/server.js"]
