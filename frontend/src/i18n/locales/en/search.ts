// ---- Global search results panel (v5 V5-17) ----
// Group labels must stay in sync with SEARCH_DOC_TYPES in store/searchResults.ts;
// the panel builds its label keys from the doc type name.
const bundle = {
  resultsAria: 'Search results',
  groupTicket: 'Tickets',
  groupUser: 'People',
  groupTeam: 'Teams',
  groupMacro: 'Macros',
  groupRouting: 'Routing rules',
  groupReference: 'Reference data',
  groupAudit: 'Activity',
  loading: 'Searching…',
  empty: 'No matches for "{{query}}"',
  emptyHint: 'Try a ticket number, name, or keyword.',
  keyboardHint: '↑↓ navigate · Enter open · Esc close',
};

export default bundle;
