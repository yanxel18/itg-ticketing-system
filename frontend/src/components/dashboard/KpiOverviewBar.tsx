import { clsx } from 'clsx';
import { AlertOctagon, Flame, Gauge, TimerReset } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useTicketStore } from '../../store/useTicketStore';

export default function KpiOverviewBar() {
  const tickets = useTicketStore((s) => s.tickets);
  const slaThreshold = useTicketStore((s) => s.slaAtRiskThresholdMinutes);
  const setSlaThreshold = useTicketStore((s) => s.setSlaThreshold);
  const { t } = useTranslation();

  const active = tickets.filter((t) => t.status !== 'resolved' && t.status !== 'closed');
  const criticalCount = active.filter((t) => t.priority === 'critical').length;
  const highCount = active.filter((t) => t.priority === 'high').length;

  const closed = tickets.filter((t) => t.status === 'resolved' || t.status === 'closed');
  const slaMet = closed.filter((t) => t.slaRemainingMinutes >= 0).length;
  const slaCompliance = closed.length > 0 ? Math.round((slaMet / closed.length) * 100) : 100;

  const withComments = tickets.filter((t) => t.comments.length > 0);
  const avgFirstResponse =
    withComments.length > 0
      ? Math.round(
          withComments.reduce((sum, t) => {
            const created = new Date(t.createdAt).getTime();
            const first = new Date(t.comments[0].createdAt).getTime();
            return sum + Math.max(0, Math.round((first - created) / 60000));
          }, 0) / withComments.length,
        )
      : 0;

  const escalated = tickets.filter((t) => t.status === 'escalated').length;
  const breached = active.filter((t) => t.slaRemainingMinutes < 0).length;

  const cards = [
    {
      label: t('queue.open'),
      value: String(active.length),
      sub: `${criticalCount} ${t('priority.critical')} · ${highCount} ${t('priority.high')}`,
      icon: Flame,
      accent: 'text-indigo-600 bg-indigo-50',
    },
    {
      label: t('queue.slaCompliance'),
      value: `${slaCompliance}%`,
      sub: t('queue.activeTicketsMeetTarget', { count: breached }),
      icon: Gauge,
      accent: slaCompliance >= 80 ? 'text-emerald-600 bg-emerald-50' : 'text-red-600 bg-red-50',
    },
    {
      label: t('queue.avgFirstResponse'),
      value: `${avgFirstResponse}m`,
      sub: t('queue.meanFirstReply'),
      icon: TimerReset,
      accent: 'text-sky-600 bg-sky-50',
    },
    {
      label: t('queue.escalatedIncidents'),
      value: String(escalated),
      sub: t('queue.currentlyInWarRoom'),
      icon: AlertOctagon,
      accent: 'text-red-600 bg-red-50',
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 px-4 pt-4 xl:grid-cols-5">
      {cards.map(({ label, value, sub, icon: Icon, accent }) => (
        <div key={label} className="rounded-lg border border-slate-200 bg-white p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{label}</span>
            <span className={clsx('flex h-7 w-7 items-center justify-center rounded-md', accent)}>
              <Icon size={15} />
            </span>
          </div>
          <div className="mt-1.5 text-2xl font-semibold tabular-nums text-slate-900">{value}</div>
          <div className="mt-0.5 text-[11px] text-slate-500">{sub}</div>
        </div>
      ))}

      <div className="col-span-2 rounded-lg border border-slate-200 bg-white p-3.5 xl:col-span-1">
        <label htmlFor="sla-threshold" className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
          {t('queue.slaAtRisk')}
        </label>
        <div className="mt-1.5 flex items-center gap-2">
          <input
            id="sla-threshold"
            type="number"
            min={0}
            value={slaThreshold}
            onChange={(e) => setSlaThreshold(Number(e.target.value))}
            className="input-base w-24 font-mono tabular-nums"
          />
          <span className="text-xs text-slate-500">{t('common.minutes')}</span>
        </div>
        <p className="mt-1 text-[11px] leading-snug text-slate-400">
          {t('queue.slaHint')}
        </p>
      </div>
    </div>
  );
}