/**
 * CORS allowlist (security audit v2 #5): reflecting any origin
 * (`origin: true`) is unsafe. Allow same-host dev origins plus explicit
 * CORS_ORIGINS entries; requests without an Origin header (curl,
 * server-to-server, the Vite proxy) still pass.
 *
 * The localhost exception is a development convenience (Vite dev server,
 * port-forwarded tools). Set CORS_ALLOW_LOCALHOST=false on a real
 * deployment so a malicious page on a staff member's own machine cannot
 * make credentialed cross-origin calls to the API.
 */
export function buildCorsOrigin(env: NodeJS.ProcessEnv = process.env) {
  const allowed = (env.CORS_ORIGINS ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  const allowLocalhost = (env.CORS_ALLOW_LOCALHOST ?? 'true') !== 'false';
  const isLocalhost = (origin: string) =>
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  return (
    origin: string | undefined,
    callback: (err: Error | null, allow?: boolean) => void,
  ) => {
    if (!origin || (allowLocalhost && isLocalhost(origin)) || allowed.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error(`Origin ${origin} not allowed by CORS`), false);
    }
  };
}