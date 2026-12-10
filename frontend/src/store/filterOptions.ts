import type {
  EnterpriseTicket,
  RoutingRule,
  UserProfile,
} from '../types/ticketing';
import {
  CATEGORIES,
  ENVIRONMENTS,
  PRIORITIES,
  USER_BASES,
} from '../types/ticketing';

/** Sentinel for the assignee dropdown's "Unassigned" option (not an agent id). */
export const UNASSIGNED_FILTER = 'unassigned';

export interface QueueFilterOptions {
  priorities: string[];
  categories: string[];
  environments: string[];
  departments: string[];
  teams: string[];
  /** Agent ids, preceded by `UNASSIGNED_FILTER`. */
  assignees: string[];
  bases: string[];
}

/**
 * Canonical values first, then values observed on loaded tickets appended —
 * legacy rows stay filterable instead of being hidden (V5-16).
 */
function unionWithLive(canonical: string[], live: string[]): string[] {
  const out = [...canonical];
  for (const value of live) {
    if (value && !out.includes(value)) out.push(value);
  }
  return out;
}

function distinct(values: (string | null | undefined)[]): string[] {
  const out: string[] = [];
  for (const value of values) {
    if (value && !out.includes(value)) out.push(value);
  }
  return out;
}

/**
 * Dropdown option lists for the queue filter bar. Enumerated fields start from
 * the same canonical constants the rest of the app uses (so lists cannot
 * diverge) and are unioned with live values from the loaded tickets, agents
 * roster and routing rules.
 */
export function buildQueueFilterOptions(
  tickets: EnterpriseTicket[],
  agents: UserProfile[],
  routingRules: RoutingRule[],
): QueueFilterOptions {
  return {
    priorities: unionWithLive(PRIORITIES, tickets.map((t) => t.priority)),
    categories: unionWithLive(CATEGORIES, tickets.map((t) => t.category)),
    environments: unionWithLive(ENVIRONMENTS, tickets.map((t) => t.environment)),
    departments: distinct(tickets.map((t) => t.requester.department)),
    teams: distinct([
      ...routingRules.map((r) => r.team),
      ...tickets.map((t) => t.assignedTeam),
    ]),
    assignees: [UNASSIGNED_FILTER, ...distinct(agents.map((a) => a.id))],
    bases: unionWithLive([...USER_BASES], tickets.map((t) => t.requester.base ?? '')),
  };
}
