/**
 * Express `trust proxy` resolution (TODO_V4 #V4-3).
 *
 * Rate limiting keys on the client IP. Without `trust proxy`, `req.ip` is the
 * socket peer — which behind a reverse proxy is the proxy itself, so every
 * client shares one bucket and the first noisy client locks out everyone.
 *
 * The default is `'loopback'`: trust the X-Forwarded-For header only when the
 * request came from a local proxy (the common single-host nginx/Traefik setup).
 * Trusting the header unconditionally would let any client forge its own
 * source address and dodge the limit entirely, which is worse than no limit.
 *
 * Set `TRUST_PROXY` to widen this when the proxy is remote, e.g.:
 *   TRUST_PROXY=1                     trust one hop
 *   TRUST_PROXY=10.0.0.0/8            trust a specific range
 *   TRUST_PROXY=*                     trust everything (direct exposure only)
 */
export function resolveTrustProxy(raw: string | undefined): string | number | boolean {
  const value = (raw ?? '').trim();
  if (!value) return 'loopback';
  if (value === '*') return true;

  const asNumber = Number(value);
  if (Number.isInteger(asNumber) && asNumber >= 0) return asNumber;

  return value;
}