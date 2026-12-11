import { useId, useMemo } from 'react';
import { clsx } from 'clsx';
import { useTranslation } from 'react-i18next';
import { useTicketStore } from '../../store/useTicketStore';
import { buildQueueFilterOptions, UNASSIGNED_FILTER } from '../../store/filterOptions';
import type { TicketStatus } from '../../types/ticketing';

const PILL_STATUSES: TicketStatus[] = ['open', 'in_progress', 'escalated', 'resolved'];

const LABEL_CLASS =
  'whitespace-nowrap text-[10px] font-medium uppercase tracking-wide text-slate-400';

function StatusPills({
  label,
  statusPills,
  setStatusPills,
}: {
  label: string;
  statusPills: 'all' | TicketStatus[];
  setStatusPills: (pills: 'all' | TicketStatus[]) => void;
}) {
  const { t } = useTranslation();
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1">
      <button
        type="button"
        aria-pressed={statusPills === 'all'}
        onClick={() => setStatusPills('all')}
        className={clsx(
          'rounded-full border px-2 py-0.5 text-[10px] font-medium transition-colors',
          statusPills === 'all'
            ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
            : 'border-slate-200 text-slate-500 hover:border-slate-300',
        )}
      >
        {t('queue.all')}
      </button>
      {PILL_STATUSES.map((s) => (
        <button
          key={s}
          type="button"
          aria-pressed={statusPills !== 'all' && statusPills.includes(s)}
          onClick={() => {
            const current = statusPills === 'all' ? [] : statusPills;
            const next = current.includes(s) ? current.filter((x) => x !== s) : [...current, s];
            setStatusPills(next.length === 0 ? 'all' : next);
          }}
          className={clsx(
            'rounded-full border px-2 py-0.5 text-[10px] font-medium transition-colors',
            statusPills !== 'all' && statusPills.includes(s)
              ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
              : 'border-slate-200 text-slate-500 hover:border-slate-300',
          )}
        >
          {t(`status.${s}`)}
        </button>
      ))}
    </div>
  );
}

function FilterSelect({
  id,
  label,
  allLabel,
  value,
  options,
  onChange,
  labelFor,
  widthClass,
}: {
  id: string;
  label: string;
  allLabel: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
  labelFor?: (value: string) => string;
  widthClass: string;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className={LABEL_CLASS}>
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={clsx('input-base !py-1 !text-xs', widthClass, value && 'filter-select-active')}
      >
        <option value="">{allLabel}</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {labelFor ? labelFor(option) : option}
          </option>
        ))}
      </select>
    </div>
  );
}

/**
 * The queue's filter controls (V5-16): free text stays only for ID/subject,
 * every enumerated field is a labelled dropdown whose options are the
 * canonical constants unioned with live values. Rendered twice (desktop table
 * header + mobile card list); `stacked` switches the mobile grid layout.
 */
export default function QueueFilterBar({ stacked = false }: { stacked?: boolean }) {
  const state = useTicketStore();
  const { filters, setColumnFilter, setStatusPills, clearQueueFilters } = state;
  const { t } = useTranslation();
  const uid = useId();

  const options = useMemo(
    () => buildQueueFilterOptions(state.tickets, state.agents, state.routingRules),
    [state.tickets, state.agents, state.routingRules],
  );

  const assigneeLabel = (id: string) => {
    if (id === UNASSIGNED_FILTER) return t('common.unassigned');
    const name = state.agents.find((a) => a.id === id)?.name ?? id;
    // V6-4: mark online agents. Native <option> elements cannot hold HTML,
    // so the dot is a text prefix.
    return state.onlineUserIds.includes(id) ? `● ${name}` : name;
  };

  const hasActiveFilters =
    Boolean(filters.idSubject.trim()) ||
    Boolean(
      filters.priority ||
        filters.category ||
        filters.environment ||
        filters.department ||
        filters.team ||
        filters.assignee ||
        filters.base,
    ) ||
    filters.statusPills !== 'all';

  const selectWidth = stacked ? '' : '!w-32';

  return (
    <div className={clsx(stacked ? 'grid grid-cols-2 gap-2' : 'flex flex-wrap items-end gap-2')}>
      <div className={clsx('flex min-w-0 flex-col gap-1', stacked && 'col-span-2')}>
        <label htmlFor={`${uid}-search`} className={LABEL_CLASS}>
          {t('queue.labelIdSubject')}
        </label>
        <input
          id={`${uid}-search`}
          type="text"
          value={filters.idSubject}
          onChange={(e) => setColumnFilter('idSubject', e.target.value)}
          placeholder={t('queue.filterIdSubject')}
          className={clsx('input-base !py-1 !text-xs', stacked ? '' : '!w-44')}
        />
      </div>

      <FilterSelect
        id={`${uid}-priority`}
        label={t('queue.labelPriority')}
        allLabel={t('queue.allPriorities')}
        value={filters.priority}
        options={options.priorities}
        onChange={(v) => setColumnFilter('priority', v)}
        labelFor={(v) => t(`priority.${v}`)}
        widthClass={selectWidth}
      />
      <FilterSelect
        id={`${uid}-category`}
        label={t('queue.labelCategory')}
        allLabel={t('queue.allCategories')}
        value={filters.category}
        options={options.categories}
        onChange={(v) => setColumnFilter('category', v)}
        labelFor={(v) => t(`category.${v}`)}
        widthClass={selectWidth}
      />
      <FilterSelect
        id={`${uid}-environment`}
        label={t('queue.labelEnvironment')}
        allLabel={t('queue.allEnvironments')}
        value={filters.environment}
        options={options.environments}
        onChange={(v) => setColumnFilter('environment', v)}
        widthClass={selectWidth}
      />
      <FilterSelect
        id={`${uid}-department`}
        label={t('queue.labelDepartment')}
        allLabel={t('queue.allDepartments')}
        value={filters.department}
        options={options.departments}
        onChange={(v) => setColumnFilter('department', v)}
        widthClass={selectWidth}
      />
      <FilterSelect
        id={`${uid}-team`}
        label={t('queue.labelTeam')}
        allLabel={t('queue.allTeams')}
        value={filters.team}
        options={options.teams}
        onChange={(v) => setColumnFilter('team', v)}
        widthClass={selectWidth}
      />
      <FilterSelect
        id={`${uid}-assignee`}
        label={t('queue.labelAssignee')}
        allLabel={t('queue.allAssignees')}
        value={filters.assignee}
        options={options.assignees}
        onChange={(v) => setColumnFilter('assignee', v)}
        labelFor={assigneeLabel}
        widthClass={stacked ? '' : '!w-36'}
      />
      <FilterSelect
        id={`${uid}-base`}
        label={t('queue.labelBase')}
        allLabel={t('queue.allBases')}
        value={filters.base}
        options={options.bases}
        onChange={(v) => setColumnFilter('base', v)}
        widthClass={selectWidth}
      />

      <div className={clsx('flex min-w-0 flex-col gap-1', stacked && 'col-span-2')}>
        <span className={LABEL_CLASS}>{t('queue.labelStatus')}</span>
        <StatusPills
          label={t('queue.labelStatus')}
          statusPills={filters.statusPills}
          setStatusPills={setStatusPills}
        />
      </div>

      {hasActiveFilters && (
        <button
          type="button"
          onClick={clearQueueFilters}
          className={clsx(
            'btn-secondary !py-1 !text-xs whitespace-nowrap',
            stacked && 'col-span-2 justify-self-start',
          )}
        >
          {t('queue.clearFilters')}
        </button>
      )}
    </div>
  );
}
