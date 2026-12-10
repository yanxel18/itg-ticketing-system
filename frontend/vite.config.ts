import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')

  // Subpath deployment (v2 #6): serve the app under VITE_BASE_PATH
  // (e.g. /ticketing/). Default '/' keeps the historical root layout.
  const base = (env.VITE_BASE_PATH || '/').trim() || '/'

  // Dev proxy: forward whatever API path the app actually uses to the
  // backend on :4000.
  //  - default:   VITE_API_URL=/graphql                 -> /graphql
  //  - subpath:   VITE_API_URL=/ticketing-api/v1/graphql
  //               -> /ticketing-api/v1 (the backend serves it under the
  //                  same prefix via its API_PREFIX env var)
  const apiUrl = (env.VITE_API_URL || '/graphql').trim() || '/graphql'
  // Dev-only: where the proxy forwards API requests. Overridable so a
  // backend running on another host/port (or inside a container network)
  // needs no code edit (TODO_V5 #V5-13). Never read by the app bundle.
  const proxyTarget = (env.VITE_DEV_PROXY_TARGET || 'http://localhost:4000').trim() || 'http://localhost:4000'
  const proxyKey = apiUrl.endsWith('/graphql')
    ? apiUrl.slice(0, -'/graphql'.length)
    : apiUrl
  // `ws: true` (TODO_V6 #V6-2): the graphql-ws subscription rides the same
  // path as the GraphQL endpoint (the backend binds the upgrade to it), so
  // the proxy must forward WebSocket upgrades, not just HTTP.
  const proxy: Record<string, { target: string; changeOrigin: boolean; ws?: boolean }> = {}
  if (proxyKey && proxyKey !== '') {
    proxy[proxyKey] = { target: proxyTarget, changeOrigin: true, ws: true }
  } else {
    proxy['/graphql'] = { target: proxyTarget, changeOrigin: true, ws: true }
  }

  return {
    plugins: [react()],
    base,
    server: {
      // Listen on all interfaces (localhost, LAN, and Tailscale IPs) so the
      // app is reachable from other tailnet devices without docker/nginx.
      host: true,
      proxy,
    },
  }
})