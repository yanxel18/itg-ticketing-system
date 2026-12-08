// ---- Create ticket ----
const bundle = {
  title: 'New Ticket',
  heading: 'Create New Ticket',
  subject: 'Subject',
  subjectPlaceholder: 'Brief summary of the incident (min 5 characters)',
  description: 'Description',
  descriptionPlaceholder: 'What happened? What have you tried?',
  detailedDescription: 'Detailed Description',
  detailedDescriptionPlaceholder: 'What happened? When did it start? Who is affected? (Markdown supported)',
  submit: 'Create Ticket',
  submitting: 'Creating…',
  requesterName: 'Requester Name',
  requesterEmail: 'Requester Email',
  affectedAsset: 'Affected Asset / CI ID',
  assetPlaceholder: 'e.g. VPN-GW-EU-01',
  initialTags: 'Initial Tags',
  removeTag: 'Remove {{tag}}',
  tagPlaceholder: 'Type a tag and press Enter or comma…',
  errSubject: 'Subject must be at least 5 characters.',
  errRequesterName: 'Requester name is required.',
  errRequesterEmail: 'Enter a valid email address.',
  errDescription: 'Description is required.',
};

export default bundle;
