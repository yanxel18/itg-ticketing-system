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
  const proxyKey = apiUrl.endsWith('/graphql')
    ? apiUrl.slice(0, -'/graphql'.length)
    : apiUrl
  const proxy: Record<string, { target: string; changeOrigin: boolean }> = {}
  if (proxyKey && proxyKey !== '') {
    proxy[proxyKey] = { target: 'http://localhost:4000', changeOrigin: true }
  } else {
    proxy['/graphql'] = { target: 'http://localhost:4000', changeOrigin: true }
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