/**
 * CORS allowlist (security audit v2 #5): reflecting any origin
 * (`origin: true`) is unsafe. Allow same-host dev origins plus explicit
 * CORS_ORIGINS entries; requests without an Origin header (curl,
 * server-to-server, the Vite proxy) still pass.
 */
export function buildCorsOrigin(env: NodeJS.ProcessEnv = process.env) {
  const allowed = (env.CORS_ORIGINS ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  const isLocalhost = (origin: string) =>
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  return (
    origin: string | undefined,
    callback: (err: Error | null, allow?: boolean) => void,
  ) => {
    if (!origin || isLocalhost(origin) || allowed.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error(`Origin ${origin} not allowed by CORS`), false);
    }
  };
}