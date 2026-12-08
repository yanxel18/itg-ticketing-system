import { Skeleton } from '../common/Skeleton';

/**
 * Placeholder rows for the ticket queue (TODO_V2 #13).
 *
 * Rendered inside the real `<table>` so the column headers and widths are
 * already correct when data arrives — a separate block would reflow the table
 * on the first render and make the whole page jump.
 *
 * Mirrors the seven columns of `TicketQueueTable`, including the checkbox
 * column, so the placeholder row aligns with the header row above it.
 */
export default function TicketQueueSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }, (_, i) => (
        <tr key={i} className="border-b border-slate-100 last:border-0">
          <td className="px-3 py-2.5">
            <Skeleton className="h-3.5 w-3.5" />
          </td>
          <td className="max-w-md px-3 py-2.5">
            <Skeleton className="h-2.5 w-16" />
            <Skeleton className="mt-1.5 h-3 w-3/4" />
            <Skeleton className="mt-1 h-2.5 w-1/2" />
          </td>
          <td className="px-3 py-2.5">
            <Skeleton className="h-4 w-14" />
          </td>
          <td className="px-3 py-2.5">
            <div className="flex items-center gap-2">
              <Skeleton className="h-6 w-6 rounded-full" />
              <div className="min-w-0 flex-1">
                <Skeleton className="h-2.5 w-20" />
                <Skeleton className="mt-1 h-2 w-14" />
              </div>
            </div>
          </td>
          <td className="px-3 py-2.5">
            <Skeleton className="h-2.5 w-16" />
            <Skeleton className="mt-1 h-2 w-12" />
          </td>
          <td className="px-3 py-2.5">
            <Skeleton className="h-4 w-16" />
          </td>
          <td className="px-3 py-2.5">
            <Skeleton className="h-4 w-16 rounded-full" />
          </td>
        </tr>
      ))}
    </>
  );
}