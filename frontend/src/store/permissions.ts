/**
 * UI gating against the session's server-computed effective permissions —
 * the PR #38/#39 pattern: the backend (`permission-keys.ts`) stays the
 * source of truth and mirrors the resulting list onto
 * `currentUser.permissions`; components only mirror that list back into
 * visible affordances, so per-user grants behave correctly and the mapping
 * cannot drift into a hardcoded role list.
 *
 * Call sites write the keys as literals, the same way Sidebar's NAV_ITEMS
 * does. A session with no permission list (offline/demo seed) gates
 * nothing — the same semantics the sidebar nav uses.
 */
export function hasPermission(granted: string[] | undefined, key: string): boolean {
  if (!granted) return true;
  return granted.includes(key);
}
