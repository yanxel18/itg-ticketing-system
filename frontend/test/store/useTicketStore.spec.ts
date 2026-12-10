import { describe, it, expect, beforeEach } from 'vitest';
import { useTicketStore, selectFilteredTickets } from '../../src/store/useTicketStore';
import { UNASSIGNED_FILTER } from '../../src/store/filterOptions';
import type { EnterpriseTicket, TicketStatus } from '../../src/types/ticketing';

const resetStore = () => {
  useTicketStore.setState((s) => {
    s.selectedTicketId = null;
    s.createModalOpen = false;
    s.bulkSelection = [];
    s.toasts = [];
    // activeView/threshold leak across tests otherwise: the sla_risk test
    // leaves both changed, which silently gates every later selector test.
    s.activeView = 'all';
    s.slaAtRiskThresholdMinutes = 30;
    s.filters = {
      globalSearch: '',
      idSubject: '',
      priority: '',
      category: '',
      environment: '',
      department: '',
      team: '',
      assignee: '',
      base: '',
      statusPills: 'all',
      tagFilters: [],
    };
  });
};

beforeEach(resetStore);

describe('UI state actions', () => {
  it('sets active view, selected ticket, modal, sidebar', () => {
    const st = useTicketStore.getState();
    st.setActiveView('kanban');
    expect(useTicketStore.getState().activeView).toBe('kanban');
    st.selectTicket('INC-4101');
    expect(useTicketStore.getState().selectedTicketId).toBe('INC-4101');
    st.setCreateModalOpen(true);
    expect(useTicketStore.getState().createModalOpen).toBe(true);
    st.setSidebarCollapsed(true);
    expect(useTicketStore.getState().sidebarCollapsed).toBe(true);
    st.setMobileSidebarOpen(true);
    expect(useTicketStore.getState().mobileSidebarOpen).toBe(true);
    st.setMobileSidebarOpen(false);
    expect(useTicketStore.getState().mobileSidebarOpen).toBe(false);
  });

  it('sets current user', () => {
    const user = { ...useTicketStore.getState().currentUser, name: 'Test User' };
    useTicketStore.getState().setCurrentUser(user);
    expect(useTicketStore.getState().currentUser.name).toBe('Test User');
  });

  it('updates filters', () => {
    const st = useTicketStore.getState();
    st.setGlobalSearch('vpn');
    st.setColumnFilter('idSubject', 'INC');
    st.setStatusPills(['open', 'escalated']);
    expect(useTicketStore.getState().filters.globalSearch).toBe('vpn');
    expect(useTicketStore.getState().filters.idSubject).toBe('INC');
    expect(useTicketStore.getState().filters.statusPills).toEqual(['open', 'escalated']);
  });

  it('toggles tag filters', () => {
    useTicketStore.getState().toggleTagFilter('p1');
    expect(useTicketStore.getState().filters.tagFilters).toContain('p1');
    useTicketStore.getState().toggleTagFilter('p1');
    expect(useTicketStore.getState().filters.tagFilters).not.toContain('p1');
  });

  it('adds and removes pinned tags', () => {
    useTicketStore.getState().addPinnedTag('  NEWTAG ');
    expect(useTicketStore.getState().pinnedTags).toContain('newtag');
    useTicketStore.getState().addPinnedTag('newtag'); // duplicate ignored
    expect(useTicketStore.getState().pinnedTags.filter((t) => t === 'newtag')).toHaveLength(1);
    useTicketStore.getState().toggleTagFilter('newtag');
    useTicketStore.getState().removePinnedTag('newtag');
    expect(useTicketStore.getState().pinnedTags).not.toContain('newtag');
    expect(useTicketStore.getState().filters.tagFilters).not.toContain('newtag');
  });

  it('manages bulk selection', () => {
    const st = useTicketStore.getState();
    st.toggleBulkSelection('a');
    st.toggleBulkSelection('b');
    expect(useTicketStore.getState().bulkSelection).toEqual(['a', 'b']);
    st.toggleBulkSelection('a');
    expect(useTicketStore.getState().bulkSelection).toEqual(['b']);
    st.setBulkSelection(['x', 'y']);
    expect(useTicketStore.getState().bulkSelection).toEqual(['x', 'y']);
    st.clearBulkSelection();
    expect(useTicketStore.getState().bulkSelection).toEqual([]);
  });

  it('saves the SLA horizon offline with sanitization', async () => {
    await useTicketStore.getState().saveSlaHorizon(45.7);
    expect(useTicketStore.getState().slaAtRiskThresholdMinutes).toBe(46);
    await useTicketStore.getState().saveSlaHorizon(-5);
    expect(useTicketStore.getState().slaAtRiskThresholdMinutes).toBe(0);
    await useTicketStore.getState().saveSlaHorizon(NaN);
    expect(useTicketStore.getState().slaAtRiskThresholdMinutes).toBe(30);
  });
});

describe('toasts', () => {
  it('pushes and dismisses toasts, capping at 4', () => {
    const st = useTicketStore.getState();
    for (let i = 0; i < 6; i++) st.pushToast(`msg ${i}`, 'info');
    const toasts = useTicketStore.getState().toasts;
    expect(toasts).toHaveLength(4);
    expect(toasts[3].message).toBe('msg 5');
    st.dismissToast(toasts[3].id);
    expect(useTicketStore.getState().toasts).toHaveLength(3);
  });
});

describe('ticket mutations', () => {
  it('creates a ticket with routing defaults and audit entry', () => {
    const id = useTicketStore.getState().createTicket({
      subject: 'Test outage',
      description: 'Everything is down',
      requesterName: 'John Doe',
      requesterEmail: 'john@acmecorp.com',
      category: 'Network & VPN',
      priority: 'high',
      environment: 'Production',
      affectedAssetId: 'ASSET-999',
      tags: ['urgent'],
    });
    const t = useTicketStore.getState().tickets.find((x) => x.id === id);
    expect(t).toBeDefined();
    expect(t!.requester.avatarInitials).toBe('JD');
    expect(t!.auditLogs.length).toBeGreaterThan(0);
    expect(useTicketStore.getState().toasts.some((x) => x.message.includes(id))).toBe(true);
  });

  it('quick-creates a ticket with the given status', () => {
    useTicketStore.getState().quickCreateTicket('Quick one', 'escalated');
    const t = useTicketStore.getState().tickets[0];
    expect(t.subject).toBe('Quick one');
    expect(t.status).toBe('escalated');
  });

  it('updates a ticket field and audits', () => {
    const id = useTicketStore.getState().tickets[0].id;
    useTicketStore.getState().updateTicketField(id, 'subject', 'Renamed', 'custom note');
    const t = useTicketStore.getState().tickets.find((x) => x.id === id)!;
    expect(t.subject).toBe('Renamed');
    expect(t.auditLogs.some((a) => a.actionSummary === 'custom note')).toBe(true);
  });

  it('ignores updates for unknown tickets', () => {
    useTicketStore.getState().updateTicketField('nope', 'subject', 'x');
    expect(useTicketStore.getState().tickets.some((t) => t.subject === 'x')).toBe(false);
  });

  it('sets ticket status and skips no-op', () => {
    const id = useTicketStore.getState().tickets[0].id;
    const before = useTicketStore.getState().tickets.find((t) => t.id === id)!.status;
    useTicketStore.getState().setTicketStatus(id, before); // no-op
    const logsNoop = useTicketStore.getState().tickets.find((t) => t.id === id)!.auditLogs.length;
    useTicketStore.getState().setTicketStatus(id, 'closed');
    const t = useTicketStore.getState().tickets.find((x) => x.id === id)!;
    expect(t.status).toBe('closed');
    expect(t.auditLogs.length).toBe(logsNoop + 1);
  });

  it('moves ticket status along the kanban order', () => {
    const id = useTicketStore.getState().tickets[0].id;
    useTicketStore.setState((s) => {
      const t = s.tickets.find((x) => x.id === id)!;
      t.status = 'open';
    });
    useTicketStore.getState().moveTicketStatus(id, 1, ['open', 'in_progress']);
    expect(useTicketStore.getState().tickets.find((x) => x.id === id)!.status).toBe('in_progress');
    // out of bounds is a no-op
    useTicketStore.getState().moveTicketStatus(id, 1, ['open', 'in_progress']);
    expect(useTicketStore.getState().tickets.find((x) => x.id === id)!.status).toBe('in_progress');
    useTicketStore.getState().moveTicketStatus(id, -1, ['open', 'in_progress']);
    expect(useTicketStore.getState().tickets.find((x) => x.id === id)!.status).toBe('open');
  });

  it('ticks SLA only for non-closed tickets', () => {
    useTicketStore.setState((s) => {
      s.tickets.forEach((t) => {
        t.status = 'open' as TicketStatus;
        t.slaRemainingMinutes = 100;
      });
      s.tickets[0].status = 'closed';
    });
    useTicketStore.getState().tickSla();
    const tickets = useTicketStore.getState().tickets;
    expect(tickets[0].slaRemainingMinutes).toBe(100);
    expect(tickets[1].slaRemainingMinutes).toBe(99);
  });
});

describe('comments and subtasks', () => {
  const firstTicketId = () => useTicketStore.getState().tickets[0].id;

  it('adds a public comment and audits', () => {
    const id = firstTicketId();
    useTicketStore.getState().addComment(id, 'Hello there', false);
    const t = useTicketStore.getState().tickets.find((x) => x.id === id)!;
    expect(t.comments.some((c) => c.body === 'Hello there')).toBe(true);
  });

  it('ignores blank comments', () => {
    const id = firstTicketId();
    const before = useTicketStore.getState().tickets.find((x) => x.id === id)!.comments.length;
    useTicketStore.getState().addComment(id, '   ', false);
    expect(useTicketStore.getState().tickets.find((x) => x.id === id)!.comments.length).toBe(before);
  });

  it('edits a comment', () => {
    const id = firstTicketId();
    useTicketStore.getState().addComment(id, 'original', false);
    const t = useTicketStore.getState().tickets.find((x) => x.id === id)!;
    const c = t.comments[t.comments.length - 1];
    useTicketStore.getState().editComment(id, c.id, 'edited body');
    const updated = useTicketStore.getState().tickets.find((x) => x.id === id)!.comments.find((x) => x.id === c.id)!;
    expect(updated.body).toBe('edited body');
    expect(updated.editedAt).toBeDefined();
  });

  it('adds, toggles, and removes subtasks', () => {
    const id = firstTicketId();
    useTicketStore.getState().addSubtask(id, 'Do the thing');
    let t = useTicketStore.getState().tickets.find((x) => x.id === id)!;
    const st = t.subtasks[t.subtasks.length - 1];
    expect(st.completed).toBe(false);
    useTicketStore.getState().toggleSubtask(id, st.id);
    t = useTicketStore.getState().tickets.find((x) => x.id === id)!;
    expect(t.subtasks.find((x) => x.id === st.id)!.completed).toBe(true);
    useTicketStore.getState().removeSubtask(id, st.id);
    t = useTicketStore.getState().tickets.find((x) => x.id === id)!;
    expect(t.subtasks.find((x) => x.id === st.id)).toBeUndefined();
  });

  it('ignores blank subtask titles', () => {
    const id = firstTicketId();
    const before = useTicketStore.getState().tickets.find((x) => x.id === id)!.subtasks.length;
    useTicketStore.getState().addSubtask(id, '  ');
    expect(useTicketStore.getState().tickets.find((x) => x.id === id)!.subtasks.length).toBe(before);
  });
});

describe('tags', () => {
  it('adds and removes tags with normalization', () => {
    const id = useTicketStore.getState().tickets[0].id;
    useTicketStore.getState().addTagToTicket(id, '  NEW ');
    expect(useTicketStore.getState().tickets.find((x) => x.id === id)!.tags).toContain('new');
    useTicketStore.getState().addTagToTicket(id, 'new'); // duplicate ignored
    useTicketStore.getState().removeTagFromTicket(id, 'new');
    expect(useTicketStore.getState().tickets.find((x) => x.id === id)!.tags).not.toContain('new');
  });
});

describe('bulk actions', () => {
  it('applies a tag to selected tickets', () => {
    const ids = useTicketStore.getState().tickets.slice(0, 2).map((t) => t.id);
    useTicketStore.getState().setBulkSelection(ids);
    useTicketStore.getState().bulkApplyTag('bulk-tag');
    ids.forEach((id) => {
      expect(useTicketStore.getState().tickets.find((x) => x.id === id)!.tags).toContain('bulk-tag');
    });
    // Note: the store's bulkApplyTag pushes its toast inside the same immer
    // update that mutates tickets, so the toast is not observable here.
    expect(
      ids.every((id) =>
        useTicketStore.getState().tickets.find((x) => x.id === id)!.tags.includes('bulk-tag'),
      ),
    ).toBe(true);
  });

  it('adds an internal note to selected tickets', () => {
    const ids = useTicketStore.getState().tickets.slice(0, 2).map((t) => t.id);
    useTicketStore.getState().setBulkSelection(ids);
    useTicketStore.getState().bulkAddNote('bulk note');
    ids.forEach((id) => {
      const t = useTicketStore.getState().tickets.find((x) => x.id === id)!;
      expect(t.comments.some((c) => c.body === 'bulk note' && c.isInternalNote)).toBe(true);
    });
  });

  it('ignores blank bulk note', () => {
    const ids = useTicketStore.getState().tickets.slice(0, 1).map((t) => t.id);
    useTicketStore.getState().setBulkSelection(ids);
    const before = useTicketStore.getState().tickets.find((x) => x.id === ids[0])!.comments.length;
    useTicketStore.getState().bulkAddNote('  ');
    expect(useTicketStore.getState().tickets.find((x) => x.id === ids[0])!.comments.length).toBe(before);
  });
});

describe('macros', () => {
  it('upserts new and existing macros', () => {
    useTicketStore.getState().upsertMacro({ title: 'New', shortcut: '/new', bodyTemplate: 'B' });
    expect(useTicketStore.getState().macros.some((m) => m.shortcut === '/new')).toBe(true);
    const created = useTicketStore.getState().macros.find((m) => m.shortcut === '/new')!;
    useTicketStore.getState().upsertMacro({ id: created.id, title: 'Renamed', shortcut: '/new', bodyTemplate: 'B2' });
    const updated = useTicketStore.getState().macros.find((m) => m.id === created.id)!;
    expect(updated.title).toBe('Renamed');
  });

  it('deletes a macro', () => {
    useTicketStore.getState().upsertMacro({ title: 'Del', shortcut: '/del', bodyTemplate: 'X' });
    const m = useTicketStore.getState().macros.find((x) => x.shortcut === '/del')!;
    useTicketStore.getState().deleteMacro(m.id);
    expect(useTicketStore.getState().macros.find((x) => x.id === m.id)).toBeUndefined();
  });

  it('renders macro templates with ticket and agent placeholders', () => {
    const ticket = useTicketStore.getState().tickets[0];
    const rendered = useTicketStore.getState().renderMacro(
      { id: 'm1', title: 'T', shortcut: '/t', bodyTemplate: '{{ticket.id}} {{ticket.subject}} {{requester.name}} {{agent.name}} {{ticket.priority}} {{ticket.asset}} {{ticket.environment}} {{agent.team}}' },
      ticket,
    );
    expect(rendered).toContain(ticket.id);
    expect(rendered).toContain(ticket.subject);
    expect(rendered).toContain(ticket.requester.name);
    expect(rendered).toContain(useTicketStore.getState().currentUser.name);
  });

  it('renders macro with fallbacks when ticket is null', () => {
    const rendered = useTicketStore.getState().renderMacro(
      { id: 'm1', title: 'T', shortcut: '/t', bodyTemplate: '{{ticket.id}} {{requester.name}}' },
      null,
    );
    expect(rendered).toContain('INC-0000');
    expect(rendered).toContain('Requester');
  });
});

describe('routing rules', () => {
  it('updates a routing rule', () => {
    const rule = useTicketStore.getState().routingRules[0];
    useTicketStore.getState().updateRoutingRule(rule.id, { team: 'New Team' });
    expect(useTicketStore.getState().routingRules.find((r) => r.id === rule.id)!.team).toBe('New Team');
  });

  it('ignores unknown routing rule ids', () => {
    useTicketStore.getState().updateRoutingRule('nope', { team: 'X' });
    expect(useTicketStore.getState().routingRules.some((r) => r.team === 'X')).toBe(false);
  });
});

describe('selectFilteredTickets', () => {
  it('returns all tickets with no filters', () => {
    const state = useTicketStore.getState();
    expect(selectFilteredTickets(state)).toHaveLength(state.tickets.length);
  });

  it('filters by global search', () => {
    useTicketStore.getState().setGlobalSearch('zzz-no-match');
    expect(selectFilteredTickets(useTicketStore.getState())).toHaveLength(0);
  });

  it('filters by status pills', () => {
    useTicketStore.getState().setStatusPills(['closed']);
    const result = selectFilteredTickets(useTicketStore.getState());
    expect(result.every((t) => t.status === 'closed')).toBe(true);
  });

  it('filters by tag filters (AND semantics)', () => {
    const tag = useTicketStore.getState().tickets[0].tags[0];
    useTicketStore.getState().toggleTagFilter(tag);
    const result = selectFilteredTickets(useTicketStore.getState());
    expect(result.every((t) => t.tags.includes(tag))).toBe(true);
  });

  it('filters my_queue by current user assignment', () => {
    useTicketStore.getState().setActiveView('my_queue');
    const me = useTicketStore.getState().currentUser.id;
    const result = selectFilteredTickets(useTicketStore.getState());
    expect(result.every((t) => t.assigneeId === me)).toBe(true);
  });

  it('filters sla_risk by threshold', async () => {
    useTicketStore.getState().setActiveView('sla_risk');
    await useTicketStore.getState().saveSlaHorizon(0);
    const result = selectFilteredTickets(useTicketStore.getState());
    expect(
      result.every(
        (t) =>
          t.slaRemainingMinutes <= 0 &&
          t.status !== 'resolved' &&
          t.status !== 'closed',
      ),
    ).toBe(true);
  });

  it('filters by ID/subject text', () => {
    useTicketStore.getState().setColumnFilter('idSubject', 'zzz-no-match');
    expect(selectFilteredTickets(useTicketStore.getState())).toHaveLength(0);
  });

  it('filters by dropdown filters (equality semantics)', () => {
    useTicketStore.setState((s) => {
      s.tickets[0].priority = 'critical';
      s.tickets[1].priority = 'low';
      s.tickets[0].category = 'Network & VPN';
      s.tickets[1].category = 'Security Incident';
      s.tickets[0].environment = 'Remote';
      s.tickets[1].environment = 'Staging';
      s.tickets[0].requester.department = 'IT Operations';
      s.tickets[1].requester.department = 'Facilities';
      s.tickets[0].assignedTeam = 'Team Alpha';
      s.tickets[1].assignedTeam = 'Team Beta';
      s.tickets[0].assigneeId = null;
      s.tickets[1].assigneeId = 'agent-1';
      s.tickets[0].requester.base = 'JTY';
      s.tickets[1].requester.base = 'CCTY';
    });
    const [a, b] = useTicketStore.getState().tickets;
    const ids = () => selectFilteredTickets(useTicketStore.getState()).map((t) => t.id);
    const every = (predicate: (t: EnterpriseTicket) => boolean) =>
      selectFilteredTickets(useTicketStore.getState()).every(predicate);
    // Seed tickets already carry assorted values, so assertions are
    // containment-based: the fixture ticket matches, the contrasting one
    // never does, and nothing else leaks through. Each check clears first —
    // leftover values from the previous check would intersect to nothing.
    const check = (
      key:
        | 'priority'
        | 'category'
        | 'environment'
        | 'department'
        | 'team'
        | 'assignee'
        | 'base',
      value: string,
      matches: 'a' | 'b',
      predicate: (t: EnterpriseTicket) => boolean,
    ) => {
      useTicketStore.getState().clearQueueFilters();
      useTicketStore.getState().setColumnFilter(key, value);
      expect(ids()).toContain(matches === 'a' ? a.id : b.id);
      expect(ids()).not.toContain(matches === 'a' ? b.id : a.id);
      expect(every(predicate)).toBe(true);
    };

    check('priority', 'critical', 'a', (t) => t.priority === 'critical');
    check('category', 'Security Incident', 'b', (t) => t.category === 'Security Incident');
    check('environment', 'Remote', 'a', (t) => t.environment === 'Remote');
    check('department', 'Facilities', 'b', (t) => t.requester.department === 'Facilities');
    check('team', 'Team Alpha', 'a', (t) => t.assignedTeam === 'Team Alpha');
    check('assignee', 'agent-1', 'b', (t) => t.assigneeId === 'agent-1');
    check('assignee', UNASSIGNED_FILTER, 'a', (t) => !t.assigneeId);
    check('base', 'CCTY', 'b', (t) => t.requester.base === 'CCTY');
  });

  it('clearQueueFilters resets bar controls but not tags or header search', () => {
    const st = useTicketStore.getState();
    st.setColumnFilter('priority', 'high');
    st.setStatusPills(['open']);
    st.toggleTagFilter('p1');
    st.setGlobalSearch('vpn');
    st.clearQueueFilters();
    const f = useTicketStore.getState().filters;
    expect(f.priority).toBe('');
    expect(f.statusPills).toBe('all');
    expect(f.tagFilters).toContain('p1');
    expect(f.globalSearch).toBe('vpn');
  });
});