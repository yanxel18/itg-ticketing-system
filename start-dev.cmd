@echo off
setlocal
REM =====================================================================
REM  ITG Ticketing System - CLI launcher (no docker compose)
REM  Starts the backend (NestJS GraphQL, :4000) and the frontend
REM  (Vite dev server, :5173, bound to all interfaces incl. Tailscale)
REM  in two separate windows. Requires the PostgreSQL database to be
REM  running on localhost:5432 (see README - Database section).
REM =====================================================================
cd /d "%~dp0"

echo Checking prerequisites...
where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js is not installed or not in PATH.
  pause
  exit /b 1
)

netstat -ano | findstr ":5432 " | findstr "LISTENING" >nul
if errorlevel 1 (
  echo [WARN] Nothing is listening on localhost:5432 - the database
  echo        may not be running. Start PostgreSQL before continuing.
  echo.
)

if not exist "backend\node_modules" (
  echo Installing backend dependencies...
  pushd backend && call npm install && popd
)
if not exist "frontend\node_modules" (
  echo Installing frontend dependencies...
  pushd frontend && call npm install && popd
)

echo Starting backend  (GraphQL API on http://localhost:4000/graphql)...
start "ticketing-api" cmd /k "cd /d "%~dp0backend" && npm run dev"

echo Starting frontend (Vite dev server on http://localhost:5173)...
start "ticketing-web" cmd /k "cd /d "%~dp0frontend" && npm run dev"

echo.
echo Both services are starting in separate windows.
echo   Frontend:  http://localhost:5173
echo   Tailscale: http://^<tailscale-ip^>:5173  (e.g. tailscale ip -4)
echo   API:       http://localhost:4000/graphql
echo.
pause
