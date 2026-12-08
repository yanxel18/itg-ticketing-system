import { clsx } from 'clsx';

/**
 * Custom AcmeCorp ITSM brand mark (TODO_V3 #V3-3): an indigo rounded tile
 * carrying a service-desk ticket with a health pulse line — "IT service
 * ticket". Rendered inline so it inherits theme colors and scales crisply.
 */
export function LogoMark({ size = 24, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={clsx('shrink-0', className)}
      role="img"
      aria-label="AcmeCorp ITSM logo"
    >
      <defs>
        <linearGradient id="acmeLogoBg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop stopColor="#6366f1" />
          <stop offset="1" stopColor="#4338ca" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="14" fill="url(#acmeLogoBg)" />
      {/* Ticket body with side notches */}
      <path
        d="M14 22a4 4 0 0 1 4-4h28a4 4 0 0 1 4 4v5a5 5 0 0 0 0 10v5a4 4 0 0 1-4 4H18a4 4 0 0 1-4-4v-5a5 5 0 0 0 0-10v-5Z"
        fill="#ffffff"
      />
      {/* Perforation */}
      <line x1="40" y1="20" x2="40" y2="44" stroke="#c7d2fe" strokeWidth="2.5" strokeDasharray="3 3.5" strokeLinecap="round" />
      {/* Health pulse line */}
      <path
        d="M18 32h6l3-7 5 14 4-9 3 2h7"
        stroke="#4f46e5"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  );
}

export default LogoMark;