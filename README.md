# ITG Ticketing System

Enterprise ticketing system — React + TypeScript + Vite frontend with a Node.js (Fastify + GraphQL + Prisma/PostgreSQL) backend, containerized with Docker Compose.

## Repository structure

```
.
├── frontend/          # React 19 + TypeScript + Vite SPA (Apollo Client, Zustand, Tailwind CSS)
├── backend/           # Node.js API (GraphQL, Prisma ORM, PostgreSQL, JWT auth)
├── docker-compose.yml # postgres + api + web services
├── AGENTS.md          # Agent working agreements and task log
└── PROJECT_STATUS.md  # Task board / progress tracker
```

## Services

| Service    | Description                    | Default URL                             |
| ---------- | ------------------------------ | --------------------------------------- |
| `web`      | Frontend SPA (nginx in Docker) | http://localhost:8080                   |
| `api`      | GraphQL API + health endpoint  | http://localhost:4000/graphql, /health  |
| `postgres` | PostgreSQL 16 database         | localhost:5432 (ticketing/ticketing)    |

## Quick start (CLI — recommended, Tailscale-ready)

Run the frontend and backend directly — **no docker compose needed for the app**:

```cmd
start-dev.cmd
```

This opens two windows: the backend (NestJS GraphQL on **:4000**) and the
frontend (Vite dev server on **:5173**, bound to all interfaces).

### Tailscale access

Both services listen on all interfaces, so any device in your tailnet can
open the app using this machine's Tailscale IP:

```
http://<tailscale-ip>:5173        # e.g. http://100.100.183.109:5173
```

Find your IP with `tailscale ip -4`. The Vite dev server proxies
`/graphql` to the backend, so a single port is enough.

### Database

The backend expects PostgreSQL on `localhost:5432` (see `backend/.env`).
The repo's docker-compose file can still provide just the database:

```bash
docker compose up -d postgres   # only the DB container; app runs via CLI
npx prisma db push && npx prisma db seed   # inside backend/
```

## Quick start (full Docker)

```bash
docker compose up --build
```

## Local development

### Frontend

```bash
cd frontend
npm install
npm run dev      # Vite dev server, proxies /graphql to http://localhost:4000
npm test         # vitest
npm run build
```

### Backend

```bash
cd backend
npm install
# configure .env (see .env.example), then:
npx prisma db push
npm run dev
```

## Environment variables

See `backend/.env.example` for backend configuration (database URL, JWT secret, port). The frontend reads no secrets at build time; API access is proxied via nginx (Docker) or the Vite dev-server proxy.

## Testing

- Frontend: Vitest + Testing Library (`frontend/`, 90% line coverage threshold on store/API layers).
- Backend: Vitest (`backend/`).
