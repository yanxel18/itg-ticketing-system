import { useEffect, useMemo, useState } from 'react';
import { clsx } from 'clsx';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  RadialBarChart,
  RadialBar,
  PolarAngleAxis,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { Activity, Timer, TrendingUp } from 'lucide-react';
import { useTicketStore } from '../../store/useTicketStore';
import { useThemeStore } from '../../store/useThemeStore';
import {
  STATUS_LABELS,
  PRIORITY_LABELS,
  type TicketStatus,
  type TicketPriority,
  type AnalyticsSlice,
} from '../../types/ticketing';

// ---- Palette ----
const STATUS_COLORS: Record<string, string> = {
  OPEN: '#6366f1',
  IN_PROGRESS: '#0ea5e9',
  PENDING_CUSTOMER: '#f59e0b',
  ESCALATED: '#ef4444',
  RESOLVED: '#22c55e',
  CLOSED: '#94a3b8',
};
const PRIORITY_COLORS: Record<string, string> = {
  CRITICAL: '#dc2626',
  HIGH: '#f97316',
  MEDIUM: '#eab308',
  LOW: '#22c55e',
};
const CATEGORY_COLORS = ['#6366f1', '#0ea5e9', '#14b8a6', '#f59e0b', '#ef4444', '#a855f7'];

// Chart chrome colors follow the active theme (read from CSS variables at
// render time; the component re-renders when the theme changes).
const chartChrome = () => {
  const dark = document.documentElement.classList.contains('dark');
  return {
    grid: dark ? '#334155' : '#e2e8f0',
    tick: dark ? '#94a3b8' : '#64748b',
    gaugeTrack: dark ? '#1e293b' : '#f1f5f9',
    tooltipBg: dark ? '#1e293b' : '#ffffff',
    tooltipBorder: dark ? '#334155' : '#e2e8f0',
  };
};

const RANGES = [
  { days: 7, label: '7 days' },
  { days: 30, label: '30 days' },
  { days: 90, label: '90 days' },
];

const pretty = (key: string, kind: 'status' | 'priority' | 'category') => {
  if (kind === 'status') return STATUS_LABELS[(key.toLowerCase() as TicketStatus)] ?? key;
  if (kind === 'priority') return PRIORITY_LABELS[(key.toLowerCase() as TicketPriority)] ?? key;
  return key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
};

const minutesToHours = (m: number) => `${(m / 60).toFixed(1)}h`;

export default function AnalyticsView() {
  const analytics = useTicketStore((s) => s.analytics);
  const loading = useTicketStore((s) => s.analyticsLoading);
  const refresh = useTicketStore((s) => s.refreshAnalytics);
  const connected = useTicketStore((s) => s.apiConnected());
  const [range, setRange] = useState(30);
  // Subscribe so charts re-render (and re-read chrome colors) on theme flip.
  useThemeStore((s) => s.resolved);

  useEffect(() => {
    void refresh(range);
  }, [range, refresh]);

  if (!connected) {
    return (
      <div className="px-4 pb-6">
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">
          Analytics require an API connection. Sign in to load dashboard data.
        </div>
      </div>
    );
  }

  if (!analytics) {
    return (
      <div className="px-4 pb-6">
        <RangeBar range={range} setRange={setRange} />
        <div className="mt-3 rounded-lg border border-slate-200 bg-white px-4 py-16 text-center text-sm text-slate-500">
          {loading ? 'Loading analytics…' : 'No analytics data available.'}
        </div>
      </div>
    );
  }

  const slaTotal = analytics.slaMet + analytics.slaBreached;
  const slaRate = slaTotal > 0 ? Math.round((analytics.slaMet / slaTotal) * 100) : 100;
  const chrome = chartChrome();

  return (
    <div className="space-y-4 px-4 pb-6">
      <RangeBar range={range} setRange={setRange} />

      {/* KPI cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard icon={Activity} label="Total tickets" value={String(analytics.total)} tint="indigo" />
        <KpiCard icon={TrendingUp} label="Open & in progress" value={String(analytics.open + analytics.inProgress)} tint="sky" />
        <KpiCard icon={Activity} label="Resolved / Closed" value={`${analytics.resolved} / ${analytics.closed}`} tint="emerald" />
        <KpiCard
          icon={Timer}
          label="Avg resolution"
          value={analytics.resolution.samples > 0 ? minutesToHours(analytics.resolution.averageMinutes) : '—'}
          sub={analytics.resolution.samples > 0 ? `median ${minutesToHours(analytics.resolution.medianMinutes)}` : 'no data'}
          tint="violet"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        {/* Trend line */}
        <div className="xl:col-span-2">
          <ChartCard title="Ticket volume trend" description={`Created vs resolved over the last ${range} days`}>
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={analytics.trend} margin={{ top: 8, right: 12, bottom: 0, left: -18 }}>
                <defs>
                  <linearGradient id="createdFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="resolvedFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#22c55e" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#22c55e" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={chrome.grid} />
                <XAxis dataKey="day" tick={{ fontSize: 10, fill: chrome.tick }} tickFormatter={(d: string) => d.slice(5)} minTickGap={20} />
                <YAxis tick={{ fontSize: 10, fill: chrome.tick }} allowDecimals={false} />
                <Tooltip labelFormatter={(d) => `Day ${d}`} contentStyle={{ backgroundColor: chrome.tooltipBg, border: `1px solid ${chrome.tooltipBorder}`, borderRadius: 8, fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 11, color: chrome.tick }} />
                <Area type="monotone" dataKey="created" name="Created" stroke="#6366f1" fill="url(#createdFill)" strokeWidth={2} />
                <Area type="monotone" dataKey="resolved" name="Resolved" stroke="#22c55e" fill="url(#resolvedFill)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>

        {/* SLA gauge */}
        <ChartCard title="SLA compliance" description="Terminal tickets meeting their target">
          <div className="relative">
            <ResponsiveContainer width="100%" height={180}>
              <RadialBarChart
                innerRadius="70%"
                outerRadius="100%"
                data={[{ name: 'SLA met', value: slaRate, fill: slaRate >= 90 ? '#22c55e' : slaRate >= 70 ? '#f59e0b' : '#ef4444' }]}
                startAngle={90}
                endAngle={-270}
              >
                <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
                <RadialBar dataKey="value" cornerRadius={8} background={{ fill: chrome.gaugeTrack }} />
              </RadialBarChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <div className="text-3xl font-semibold text-slate-900">{slaRate}%</div>
              <div className="text-[11px] text-slate-500">
                {analytics.slaMet} met · {analytics.slaBreached} breached
              </div>
            </div>
          </div>
        </ChartCard>

        {/* Status donut */}
        <ChartCard title="Status mix" description="All tickets by current status">
          <Donut data={analytics.byStatus} colorOf={(k) => STATUS_COLORS[k] ?? '#94a3b8'} labelOf={(k) => pretty(k, 'status')} />
        </ChartCard>

        {/* Priority donut */}
        <ChartCard title="Priority mix" description="All tickets by priority">
          <Donut data={analytics.byPriority} colorOf={(k) => PRIORITY_COLORS[k] ?? '#94a3b8'} labelOf={(k) => pretty(k, 'priority')} />
        </ChartCard>

        {/* Resolution stats */}
        <ChartCard title="Resolution time" description="Time from creation to resolution">
          <ResolutionStats stats={analytics.resolution} />
        </ChartCard>
      </div>

      {/* Category bar */}
      <ChartCard title="Category breakdown" description="Ticket count per category">
        <ResponsiveContainer width="100%" height={260}>
          <BarChart
            data={analytics.byCategory.map((s) => ({ name: pretty(s.key, 'category'), count: s.count }))}
            margin={{ top: 8, right: 12, bottom: 0, left: -18 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke={chrome.grid} />
            <XAxis dataKey="name" tick={{ fontSize: 10, fill: chrome.tick }} interval={0} angle={-12} textAnchor="end" height={60} />
            <YAxis tick={{ fontSize: 10, fill: chrome.tick }} allowDecimals={false} />
            <Tooltip contentStyle={{ backgroundColor: chrome.tooltipBg, border: `1px solid ${chrome.tooltipBorder}`, borderRadius: 8, fontSize: 12 }} />
            <Bar dataKey="count" name="Tickets" radius={[6, 6, 0, 0]}>
              {analytics.byCategory.map((_, i) => (
                <Cell key={i} fill={CATEGORY_COLORS[i % CATEGORY_COLORS.length]} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      {/* Agent workload */}
      <ChartCard title="Agent workload" description="Open vs resolved/closed assignments">
        {analytics.agentWorkload.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">No agent assignments recorded.</p>
        ) : (
          <ResponsiveContainer width="100%" height={Math.max(200, analytics.agentWorkload.length * 42)}>
            <BarChart
              data={analytics.agentWorkload.map((w) => ({ name: w.name, open: w.open, done: w.resolvedOrClosed }))}
              layout="vertical"
              margin={{ top: 4, right: 12, bottom: 0, left: 40 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke={chrome.grid} />
              <XAxis type="number" tick={{ fontSize: 10, fill: chrome.tick }} allowDecimals={false} />
              <YAxis type="category" dataKey="name" tick={{ fontSize: 11, fill: chrome.tick }} width={90} />
              <Tooltip contentStyle={{ backgroundColor: chrome.tooltipBg, border: `1px solid ${chrome.tooltipBorder}`, borderRadius: 8, fontSize: 12 }} />
              <Legend wrapperStyle={{ fontSize: 11, color: chrome.tick }} />
              <Bar dataKey="open" name="Open" fill="#6366f1" radius={[0, 4, 4, 0]} />
              <Bar dataKey="done" name="Resolved/Closed" fill="#22c55e" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </ChartCard>

      <p className="px-1 text-[11px] text-slate-400">
        CSAT is not captured by the current data model and is omitted from this dashboard.
      </p>
    </div>
  );
}

function RangeBar({ range, setRange }: { range: number; setRange: (d: number) => void }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Range</span>
      {RANGES.map((r) => (
        <button
          key={r.days}
          type="button"
          onClick={() => setRange(r.days)}
          className={clsx(
            'rounded-md px-2.5 py-1 text-xs transition-colors',
            range === r.days ? 'bg-indigo-600 font-medium text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200',
          )}
        >
          {r.label}
        </button>
      ))}
    </div>
  );
}

const TINTS: Record<string, string> = {
  indigo: 'bg-indigo-50 text-indigo-600',
  sky: 'bg-sky-50 text-sky-600',
  emerald: 'bg-emerald-50 text-emerald-600',
  violet: 'bg-violet-50 text-violet-600',
};

function KpiCard({
  icon: Icon,
  label,
  value,
  sub,
  tint,
}: {
  icon: typeof Activity;
  label: string;
  value: string;
  sub?: string;
  tint: string;
}) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3">
      <div className={clsx('flex h-9 w-9 shrink-0 items-center justify-center rounded-md', TINTS[tint] ?? TINTS.indigo)}>
        <Icon size={18} />
      </div>
      <div className="min-w-0">
        <div className="truncate text-[11px] font-medium uppercase tracking-wide text-slate-400">{label}</div>
        <div className="text-lg font-semibold text-slate-900">{value}</div>
        {sub && <div className="text-[11px] text-slate-500">{sub}</div>}
      </div>
    </div>
  );
}

function ChartCard({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white">
      <div className="border-b border-slate-200 px-4 py-3">
        <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
        {description && <p className="text-[11px] text-slate-400">{description}</p>}
      </div>
      <div className="p-4">{children}</div>
    </section>
  );
}

function Donut({
  data,
  colorOf,
  labelOf,
}: {
  data: AnalyticsSlice[];
  colorOf: (k: string) => string;
  labelOf: (k: string) => string;
}) {
  const rows = useMemo(() => data.filter((d) => d.count > 0), [data]);
  const chrome = chartChrome();
  if (rows.length === 0) {
    return <p className="py-10 text-center text-sm text-slate-500">No data.</p>;
  }
  return (
    <ResponsiveContainer width="100%" height={220}>
      <PieChart>
        <Pie data={rows} dataKey="count" nameKey="key" innerRadius={48} outerRadius={80} paddingAngle={2}>
          {rows.map((entry) => (
            <Cell key={entry.key} fill={colorOf(entry.key)} />
          ))}
        </Pie>
        <Tooltip
          formatter={(v, k) => [String(v), labelOf(String(k))]}
          contentStyle={{ backgroundColor: chrome.tooltipBg, border: `1px solid ${chrome.tooltipBorder}`, borderRadius: 8, fontSize: 12 }}
        />
        <Legend wrapperStyle={{ fontSize: 11, color: chrome.tick }} formatter={(value) => labelOf(String(value))} />
      </PieChart>
    </ResponsiveContainer>
  );
}

function ResolutionStats({
  stats,
}: {
  stats: { averageMinutes: number; medianMinutes: number; fastestMinutes: number; slowestMinutes: number; samples: number };
}) {
  if (stats.samples === 0) {
    return <p className="py-10 text-center text-sm text-slate-500">No resolved tickets yet.</p>;
  }
  const items = [
    { label: 'Fastest', value: minutesToHours(stats.fastestMinutes) },
    { label: 'Median', value: minutesToHours(stats.medianMinutes) },
    { label: 'Average', value: minutesToHours(stats.averageMinutes) },
    { label: 'Slowest', value: minutesToHours(stats.slowestMinutes) },
  ];
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        {items.map((it) => (
          <div key={it.label} className="rounded-md bg-slate-50 px-3 py-2">
            <div className="text-[11px] font-medium uppercase tracking-wide text-slate-400">{it.label}</div>
            <div className="text-base font-semibold text-slate-900">{it.value}</div>
          </div>
        ))}
      </div>
      <p className="text-[11px] text-slate-400">Based on {stats.samples} resolved ticket{stats.samples === 1 ? '' : 's'}.</p>
    </div>
  );
}