// @ts-check

// Documentation sidebar. Ordered so a new reader meets the system before the
// internals: what it is, how it is built, then how to use and operate it.

/** @type {import('@docusaurus/plugin-content-docs').SidebarsConfig} */
const sidebars = {
  mainSidebar: [
    'intro',
    {
      type: 'category',
      label: 'Getting started',
      collapsed: false,
      items: [
        'getting-started/first-steps',
        'getting-started/architecture',
        'getting-started/technology',
      ],
    },
    {
      type: 'category',
      label: 'User interface',
      link: {type: 'doc', id: 'ui/overview'},
      items: [
        'ui/sign-in',
        'ui/ticket-queue',
        'ui/ticket-detail',
        'ui/kanban',
        'ui/analytics',
        'ui/macros-and-reference',
        'ui/admin-settings',
        'ui/user-management',
        'ui/email-notifications',
        'ui/notifications',
        'ui/profile-and-changelog',
      ],
    },
    {
      type: 'category',
      label: 'API',
      link: {type: 'doc', id: 'api/graphql'},
      items: ['api/authentication', 'api/permissions', 'api/errors', 'api/realtime'],
    },
    {
      type: 'category',
      label: 'Data model',
      link: {type: 'doc', id: 'data/schema'},
      items: ['data/enums', 'data/search-index'],
    },
    {
      type: 'category',
      label: 'Operations',
      link: {type: 'doc', id: 'operations/installation'},
      items: [
        'operations/configuration',
        'operations/security',
        'operations/backups',
        'operations/pilot-onboarding',
        'operations/development',
        'CHANGELOG',
      ],
    },
  ],
};

export default sidebars;