// ---- Macros & routing ----
const bundle = {
  required: 'Macro title and shortcut are required',
  updated: 'Macro updated',
  created: 'Macro created',
  title: 'Response Macros',
  newMacro: 'New Macro',
  macroTitle: 'Macro Title',
  titlePlaceholder: 'e.g. VPN Session Reset',
  shortcut: 'Trigger Shortcut',
  bodyTemplate: 'Body Template',
  bodyTemplateHint: "(supports {{ticket.id}}, {{requester.name}}, {{agent.name}})",
  livePreview: 'Live Preview (sample ticket)',
  updateMacro: 'Update Macro',
  createMacro: 'Create Macro',
  cancelEdit: 'Cancel Edit',
  editAria: 'Edit {{title}}',
  deleteAria: 'Delete {{title}}',
  deleted: 'Macro "{{title}}" deleted',
  routingTitle: 'Team Routing & SLA Policies',
  routingDesc: 'Default routing applied when new tickets are created per category.',
  slaTarget: 'SLA target: {{minutes}}m',
  teamPlaceholder: 'Team',
  slaTargetTitle: 'SLA target minutes',
  categoriesCovered: 'Categories covered:',
};

export default bundle;
