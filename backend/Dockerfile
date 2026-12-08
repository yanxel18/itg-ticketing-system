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
# Push schema then start the API.
#
# Seeding is deliberately NOT done here, and it CANNOT be done in this image:
# `npm run prisma:seed` runs `ts-node`, which is a devDependency removed by the
# `npm prune --omit=dev` in the build stage (verified: node_modules/ts-node is
# absent from the built image). Seed against the published database port from
# the host instead — see docs/docs/operations/installation.md.
CMD ["sh", "-c", "npx prisma db push --skip-generate && node dist/src/main.js"]