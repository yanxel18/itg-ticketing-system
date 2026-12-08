import { clsx } from 'clsx';

/**
 * Skeleton placeholders (TODO_V2 #13).
 *
 * Shown while data is in flight so the layout is already the right shape
 * instead of collapsing to "empty" and then jumping when the fetch lands.
 *
 * Two accessibility rules that are easy to get wrong here:
 *  - The whole block is `aria-hidden`, because a shimmering div conveys
 *    nothing to a screen reader and would otherwise be read as noise. The
 *    surrounding view keeps its own "loading" status text for that audience.
 *  - `motion-reduce:animate-none` respects `prefers-reduced-motion`; a
 *    continuously pulsing block is genuinely unpleasant for some users.
 */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={clsx('animate-pulse rounded bg-slate-200 motion-reduce:animate-none', className)}
    />
  );
}

/**
 * Placeholder tiles matching `KpiOverviewBar`'s real grid
 * (`grid-cols-2 ... xl:grid-cols-5`, `p-3.5`). Matched deliberately: a
 * skeleton that occupies a different footprint than the content it stands in
 * for causes a second reflow when the data lands.
 *
 * `count` mirrors that component's `cards` array (verified against the live
 * DOM: 4 tiles of 86px), and excludes the SLA-threshold input, which is a
 * separate tile outside `cards`. Add a card there and this default changes.
 */
export function SkeletonKpiRow({ count = 4 }: { count?: number }) {
  return (
    <div aria-hidden="true" className="grid grid-cols-2 gap-3 px-4 pt-4 xl:grid-cols-5">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="rounded-lg border border-slate-200 bg-white p-3.5">
          <Skeleton className="h-2.5 w-20" />
          <Skeleton className="mt-2 h-6 w-12" />
          <Skeleton className="mt-1 h-2.5 w-24" />
        </div>
      ))}
    </div>
  );
}

export default Skeleton;