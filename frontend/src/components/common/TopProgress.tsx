import { useEffect, useState } from 'react';
import { clsx } from 'clsx';
import { useTicketStore } from '../../store/useTicketStore';

/**
 * Thin progress line across the top of the viewport (TODO_V2 #13).
 *
 * Shown while any API request is in flight. Deliberately not a percentage:
 * the app fires several independent GraphQL calls at once and there is no way
 * to know how far along any of them is, so a fake percentage would be a
 * promise the code cannot keep. An indeterminate sweep says "waiting" honestly.
 *
 * Holds the bar open for `MIN_VISIBLE_MS` before hiding it. Without that, a
 * fast response shows and removes a 2px line within a frame or two, which
 * reads as a flicker rather than feedback.
 */
const MIN_VISIBLE_MS = 400;

export default function TopProgress() {
  const busy = useTicketStore((s) => s.busy);
  // Separate from `busy` so the bar can linger briefly after the work ends.
  const [settled, setSettled] = useState(true);

  useEffect(() => {
    if (busy) {
      setSettled(false);
      return;
    }
    const timer = setTimeout(() => setSettled(true), MIN_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [busy]);

  if (settled) return null;

  return (
    <div
      // Decorative: the store's own status text is what a screen reader needs,
      // and an unlabelled progress bar with no value is not actionable.
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-0.5 overflow-hidden"
    >
      <div
        className={clsx(
          'h-full w-1/3 animate-topprogress rounded-full bg-indigo-500 transition-opacity duration-200 motion-reduce:animate-none',
          busy ? 'opacity-100' : 'opacity-0',
        )}
      />
    </div>
  );
}