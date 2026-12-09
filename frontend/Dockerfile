# ---- Build stage ----
FROM node:20-alpine AS build
WORKDIR /app

# All app configuration is injected at build time via build args — VITE_*
# values are baked into the bundle, so a subpath/rebranded deployment is a
# compose/env change, never a code edit (TODO_V5 #V5-13). Defaults reproduce
# the historical root-layout build; docker-compose passes the real values
# from the server-side .env (see the root .env.example).
ARG VITE_APP_TITLE="AcmeCorp ITSM"
ARG VITE_APP_SUBTITLE="Enterprise Workspace"
ARG VITE_API_URL="/graphql"
ARG VITE_BASE_PATH="/"
ARG VITE_DEFAULT_LOGIN_USERNAME="ad0000001"
ENV VITE_APP_TITLE=$VITE_APP_TITLE \
    VITE_APP_SUBTITLE=$VITE_APP_SUBTITLE \
    VITE_API_URL=$VITE_API_URL \
    VITE_BASE_PATH=$VITE_BASE_PATH \
    VITE_DEFAULT_LOGIN_USERNAME=$VITE_DEFAULT_LOGIN_USERNAME

COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# ---- Serve stage ----
FROM nginx:alpine
# The nginx config is an envsubst template: the official image renders
# /etc/nginx/templates/*.template at container start. These ENV defaults
# reproduce the historical root-layout behaviour byte-for-byte; a gateway
# deployment (Traefik) overrides them per environment.
ENV APP_BASE_PATH="/" \
    API_GRAPHQL_PATH="/graphql" \
    API_HEALTH_PATH="/health" \
    API_PROXY_TARGET="http://api:4000"
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]