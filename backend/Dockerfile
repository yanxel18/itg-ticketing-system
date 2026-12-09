# ---- Build stage ----
FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY prisma ./prisma
RUN npx prisma generate
COPY tsconfig*.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

# ---- Run stage ----
FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package*.json ./
COPY prisma ./prisma
EXPOSE 4000
# Schema migrations are NOT applied on container start (TODO_V5 V5-2).
#
# A bad migration applied on every reboot is a self-inflicted outage, so the
# deploy runbook runs an explicit one-shot step instead:
#   docker compose run --rm api npm run prisma:migrate
# The `prisma` CLI is a runtime dependency (not pruned), so this works offline
# inside the image with the lockfile-pinned version — no registry download.
# Order matters: ReferenceService.onModuleInit upserts reference values and
# fails to boot against an unmigrated database, so migrate before `up`.
#
# Seeding is deliberately NOT done here, and it CANNOT be done in this image:
# `npm run prisma:seed` runs `ts-node`, which is a devDependency removed by the
# `npm prune --omit=dev` in the build stage (verified: node_modules/ts-node is
# absent from the built image). Seed against the published database port from
# the host instead — see docs/docs/operations/installation.md.
CMD ["node", "dist/src/main.js"]