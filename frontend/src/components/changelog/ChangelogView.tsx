import { clsx } from 'clsx';
import { ShieldCheck, Wrench, PlusCircle, Lock } from 'lucide-react';
import { CHANGELOG_ENTRIES, type ChangelogEntry } from '../../data/changelog';

const TYPE_META: Record<ChangelogEntry['items'][number]['type'], { label: string; icon: typeof PlusCircle; className: string }> = {
  added: { label: 'Added', icon: PlusCircle, className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  changed: { label: 'Changed', icon: Wrench, className: 'bg-sky-50 text-sky-700 border-sky-200' },
  fixed: { label: 'Fixed', icon: ShieldCheck, className: 'bg-amber-50 text-amber-700 border-amber-200' },
  security: { label: 'Security', icon: Lock, className: 'bg-rose-50 text-rose-700 border-rose-200' },
};

export default function ChangelogView() {
  return (
    <div className="mx-auto max-w-3xl space-y-4 px-4 pb-8">
      <p className="text-xs text-slate-500">
        Every user-facing change, with its date and release. Source: <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px]">frontend/CHANGELOG.md</code>
      </p>
      {CHANGELOG_ENTRIES.map((entry) => (
        <section key={entry.release} className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
          <header className="mb-3 flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-indigo-600 px-2 py-0.5 text-xs font-semibold text-white">{entry.release}</span>
            <h2 className="text-sm font-semibold text-slate-900">{entry.title}</h2>
            <time className="ml-auto text-xs tabular-nums text-slate-500">{entry.date}</time>
          </header>
          <ul className="space-y-2">
            {entry.items.map((item, i) => {
              const meta = TYPE_META[item.type];
              const Icon = meta.icon;
              return (
                <li key={i} className="flex items-start gap-2 text-sm text-slate-700">
                  <span className={clsx('mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide', meta.className)}>
                    <Icon size={10} /> {meta.label}
                  </span>
                  <span>{item.text}</span>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}