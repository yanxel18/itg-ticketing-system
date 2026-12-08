import helmet from 'helmet';
import type { HelmetOptions } from 'helmet';

/**
 * HTTP security headers (V4-4).
 *
 * This API serves **JSON only** — a GraphQL POST and a health GET, with no
 * HTML document, no playground and no server-rendered page. That matters,
 * because it decides which headers actually do anything here:
 *
 *  - **Enforced:** `X-Content-Type-Options`, `X-Frame-Options`,
 *    `Referrer-Policy`, `Cross-Origin-*`, `X-DNS-Prefetch-Control`,
 *    `Origin-Agent-Cluster`, HSTS, and stripping `X-Powered-By`. These are
 *    honoured regardless of response type.
 *  - **Inert:** `Content-Security-Policy`. Browsers only evaluate a CSP
 *    against a *document* they parse; it is ignored on
 *    `Content-Type: application/json`. It is still set — as defence in depth
 *    if an HTML surface is ever added, and because proxies/scanners read it —
 *    but no `connect-src`/`script-src` value in here can change what the UI is
 *    allowed to do. The UI's own CSP (if any) belongs to whatever serves its
 *    HTML, i.e. the Vite dev server or the production web host.
 *
 * `style-src 'unsafe-inline'` is therefore not needed and is not granted; if an
 * HTML surface is added later it must get its own reviewed policy.
 */

export function buildHelmetOptions(
  env: NodeJS.ProcessEnv = process.env,
): HelmetOptions {
  const isProduction = env.NODE_ENV === 'production';

  return {
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        ...SECURITY_DIRECTIVES,
        // Only meaningful behind TLS, and only added where TLS terminates.
        // Without it the browser keeps requesting http:// subresources, which
        // is exactly the plaintext LAN/Tailscale posture this project runs —
        // so it must stay off outside production.
        ...(isProduction ? { 'upgrade-insecure-requests': [] } : {}),
      },
    },
    // HSTS pins HTTPS for a whole domain, so it must never be issued from an
    // origin still served over plain HTTP — browsers would then refuse the
    // plaintext LAN/Tailscale access this project documents.
    strictTransportSecurity: isProduction
      ? { maxAge: 31_536_000, includeSubDomains: true }
      : false,
    // Unconditional: MIME confusion is not environment-specific.
    noSniff: true,
    // Deny framing outright; the API is never embedded.
    frameguard: { action: 'deny' },
    // Strip the `X-Powered-By: Express` fingerprint.
    hidePoweredBy: true,
    // Never leak the request URL as a referrer.
    referrerPolicy: { policy: 'no-referrer' },
    // The API embeds nothing cross-origin, so isolate the window.
    crossOriginOpenerPolicy: { policy: 'same-origin' },
    crossOriginResourcePolicy: { policy: 'same-origin' },
    crossOriginEmbedderPolicy: false,
    dnsPrefetchControl: { allow: false },
    originAgentCluster: true,
    permittedCrossDomainPolicies: { permittedPolicies: 'none' },
  };
}

/**
 * A deliberately conservative policy. Kept environment-independent: since it
 * is not enforced on JSON responses, there is nothing to tune per deployment,
 * and a policy that quietly changes with `NODE_ENV` would be misleading.
 */
const SECURITY_DIRECTIVES: NonNullable<
  Exclude<HelmetOptions['contentSecurityPolicy'], boolean | undefined>
>['directives'] = {
  'default-src': ["'self'"],
  // No inline or eval: if an HTML surface is ever added, it should get its own
  // reviewed policy rather than inherit a blanket allowance.
  'script-src': ["'self'"],
  'object-src': ["'none'"],
  'base-uri': ["'self'"],
  'form-action': ["'self'"],
  'frame-ancestors': ["'self'"],
};

/** The middleware factory to pass to `app.use()`. */
export function securityHeaders(env: NodeJS.ProcessEnv = process.env) {
  return helmet(buildHelmetOptions(env));
}