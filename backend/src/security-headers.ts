import helmet from 'helmet';
import type { HelmetOptions } from 'helmet';

/**
 * `helmet` only exports `HelmetOptions`; the CSP-directive record is internal.
 * Derived here so the policy builder keeps a precise, non-`any` type.
 */
type CspOptions = Exclude<HelmetOptions['contentSecurityPolicy'], boolean | undefined>;
type CspDirectives = Extract<CspOptions, { directives: unknown }>['directives'];
/** The shape returned by `buildContentSecurityPolicy` (always the object form). */
export type CspPolicy = Required<Pick<Extract<CspOptions, { directives: unknown }>, 'directives'>> & {
  useDefaults: false;
};

/**
 * HTTP security headers (V4-4).
 *
 * The API serves only JSON (GraphQL POST + the health GET), so a fairly tight
 * policy is safe. Two carve-outs are deliberate:
 *
 *  - `style-src 'unsafe-inline'`: the theme no-flash boot script in
 *    `frontend/index.html` writes `documentElement.style.colorScheme`, and
 *    React renders inline styles for computed colours. Hashing those would
 *    mean re-hashing on every change; the risk of allowing inline styles is
 *    cosmetic, unlike scripts.
 *  - No `'unsafe-eval'`/`'unsafe-inline'` in `script-src`: the API never
 *    serves HTML documents, so it needs no script allowance at all. The Vite
 *    dev server serves its own page and sets its own headers.
 */

/** Where the UI is served from, used for `connect-src` in development. */
const DEV_UI_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
];

export function buildContentSecurityPolicy(
  env: NodeJS.ProcessEnv = process.env,
): CspPolicy {
  const isProduction = env.NODE_ENV === 'production';
  const extraConnect = (env.CSP_CONNECT_SRC ?? '')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);

  // `useDefaults: true` would add `upgrade-insecure-requests`, which tells the
  // browser to rewrite every http:// subresource to https://. That is correct
  // behind TLS but breaks plaintext deployments outright — and this API is
  // documented (AGENTS.md) as being reached directly over HTTP on the LAN /
  // Tailscale IPs with no TLS terminator. The directive list is therefore
  // written out explicitly and that one directive is added only for production.
  const directives: CspDirectives = {
    'default-src': ["'self'"],
    'script-src': ["'self'"],
    // The theme no-flash boot script writes `element.style`, and React renders
    // inline styles for computed colours; neither can be hashed.
    'style-src': ["'self'", "'unsafe-inline'"],
    'img-src': ["'self'", 'data:', 'blob:'],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'self'"],
    'font-src': ["'self'", 'data:'],
    // In development the UI origin must be able to reach the API through the
    // Vite proxy / direct CORS calls; `connect-src` also covers GraphQL.
    'connect-src': [
      "'self'",
      ...(isProduction ? [] : DEV_UI_ORIGINS),
      ...extraConnect,
    ],
  };

  if (isProduction) {
    // An empty value serialises to the bare directive name, which is how
    // `upgrade-insecure-requests` is written in a CSP header.
    directives['upgrade-insecure-requests'] = [];
  }

  return { useDefaults: false, directives };
}

/**
 * HSTS pins HTTPS for a whole domain. Issuing it from a plaintext origin would
 * make browsers refuse plain HTTP for that host, so it is production-only.
 */
export function buildHelmetOptions(
  env: NodeJS.ProcessEnv = process.env,
): HelmetOptions {
  const isProduction = env.NODE_ENV === 'production';

  return {
    contentSecurityPolicy: buildContentSecurityPolicy(env),
    // Set only where TLS terminates, so browsers never pin HTTPS for a host
    // that is still served over plain HTTP.
    strictTransportSecurity: isProduction
      ? { maxAge: 31_536_000, includeSubDomains: true }
      : false,
    // `nosniff` is unconditional: MIME confusion is not environment-specific.
    noSniff: true,
    // Deny framing outright; the UI is never embedded by the API.
    frameguard: { action: 'deny' },
    // Strip the `X-Powered-By: Express` fingerprint.
    hidePoweredBy: true,
    // Keep the Origin header on cross-origin requests (CORS relies on it)
    // but never leak the full URL as a referrer.
    referrerPolicy: { policy: 'no-referrer' },
    // The UI uses no cross-origin embeds, so isolate the window.
    crossOriginOpenerPolicy: { policy: 'same-origin' },
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: 'same-origin' },
    dnsPrefetchControl: { allow: false },
    originAgentCluster: true,
    permittedCrossDomainPolicies: { permittedPolicies: 'none' },
  };
}

/** The middleware factory to pass to `app.use()`. */
export function securityHeaders(env: NodeJS.ProcessEnv = process.env) {
  return helmet(buildHelmetOptions(env));
}