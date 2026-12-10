// ---- Store toasts ----
const bundle = {
  tagApplied: 'Tag "{{tag}}" applied to {{count}} ticket(s)',
  noteAdded: 'Internal note added to {{count}} ticket(s)',
  created: '{{id}} created',
  passwordChanged: 'Password changed',
  smtpSaved: 'SMTP settings saved',
  templateSaved: 'Template saved',
  granted: 'Granted {{permission}}',
  revoked: 'Revoked {{permission}}',
  signedInAs: 'Signed in as {{name}}',
  signedOut: 'Signed out',
  refCreated: 'Reference value {{key}} created',
  refUpdated: 'Reference value {{key}} updated',
  refArchived: 'Reference value {{key}} archived',
  refRestored: 'Reference value {{key}} restored',
  refCreateFailed: 'Create reference value failed: {{error}}',
  refUpdateFailed: 'Update reference value failed: {{error}}',
  refArchiveFailed: 'Archive reference value failed: {{error}}',
  refRestoreFailed: 'Restore reference value failed: {{error}}',
  searchReindexed: 'Search index rebuilt ({{count}} documents)',
  searchReindexFailed: 'Search reindex failed: {{error}}',
  slaHorizonSaved: 'SLA at-risk horizon saved',
};

export default bundle;
