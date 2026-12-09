// @ts-check
// Docusaurus configuration for the Enterprise ITSM Ticketing System docs
// (TODO_V2 #17). Runs in Node.js — no browser APIs here.

import {themes as prismThemes} from 'prism-react-renderer';

// Overridable so the same config works for a local build and for a
// subpath deployment without editing the file.
const url = process.env.DOCS_URL ?? 'https://yanxel18.github.io';
const baseUrl = process.env.DOCS_BASE_URL ?? '/';
const repoUrl = 'https://github.com/yanxel18/itg-ticketing-system';

/** @type {import('@docusaurus/types').Config} */
const config = {
  title: 'Enterprise ITSM',
  tagline: 'Documentation for the AcmeCorp ITSM Ticketing System',
  favicon: 'img/favicon.ico',

  future: {
    v4: true,
  },

  url,
  baseUrl,
  trailingSlash: false,

  // Broken links fail the build. Documentation that links to a page which no
  // longer exists is worse than no link, and a build failure is the only
  // reliable way to notice.
  onBrokenLinks: 'throw',
  onDuplicateRoutes: 'throw',

  markdown: {
    // Mermaid diagrams are used throughout these docs. Without this flag and the
    // `@docusaurus/theme-mermaid` theme below, diagram blocks compile as plain
    // fenced code and render as raw text — which looks like a diagram in the
    // source file and is not one on the page.
    mermaid: true,
    hooks: {
      // A missing screenshot is a broken document, so this fails the build too.
      // Markdown *links* stay warnings: they frequently point at repository
      // files whose paths legitimately differ from documentation slugs.
      onBrokenMarkdownImages: 'throw',
      onBrokenMarkdownLinks: 'warn',
    },
  },

  i18n: {
    defaultLocale: 'en',
    locales: ['en'],
  },

  presets: [
    [
      'classic',
      /** @type {import('@docusaurus/preset-classic').Options} */
      ({
        docs: {
          sidebarPath: './sidebars.js',
          routeBasePath: '/',
          editUrl: `${repoUrl}/tree/main/docs/`,
        },
        // No blog: this documents a product, not a project journal. Release
        // history lives in CHANGELOG.md and the in-app Changelog view.
        blog: false,
        theme: {
          customCss: './src/css/custom.css',
        },
      }),
    ],
  ],

  themes: ['@docusaurus/theme-mermaid'],

  themeConfig:
    /** @type {import('@docusaurus/preset-classic').ThemeConfig} */
    ({
      mermaid: {
        // Follow the site's light/dark toggle rather than picking one.
        theme: {light: 'neutral', dark: 'dark'},
      },
      colorMode: {
        defaultMode: 'light',
        disableSwitch: false,
        respectPrefersColorScheme: true,
      },
      navbar: {
        title: 'Enterprise ITSM',
        logo: {
          alt: 'Enterprise ITSM',
          src: 'img/logo.svg',
        },
        items: [
          {
            type: 'docSidebar',
            sidebarId: 'mainSidebar',
            position: 'left',
            label: 'Docs',
          },
          {
            href: `${repoUrl}/blob/main/frontend/CHANGELOG.md`,
            label: 'Changelog',
            position: 'left',
          },
          {
            href: repoUrl,
            label: 'GitHub',
            position: 'right',
          },
        ],
      },
      footer: {
        style: 'dark',
        links: [
          {
            title: 'Documentation',
            items: [
              {label: 'Overview', to: '/intro'},
              {label: 'Architecture', to: '/getting-started/architecture'},
              {label: 'User interface', to: '/ui/overview'},
              {label: 'API reference', to: '/api/graphql'},
            ],
          },
          {
            title: 'Operations',
            items: [
              {label: 'Installation', to: '/operations/installation'},
              {label: 'Configuration', to: '/operations/configuration'},
              {label: 'Security', to: '/operations/security'},
            ],
          },
          {
            title: 'Repository',
            items: [
              {label: 'GitHub', href: repoUrl},
              {label: 'Security audit', href: `${repoUrl}/blob/main/SECURITY_AUDIT.md`},
              {label: 'Project status', href: `${repoUrl}/blob/main/PROJECT_STATUS.md`},
            ],
          },
        ],
        copyright: `Copyright © ${new Date().getFullYear()} AcmeCorp. Built with Docusaurus.`,
      },
      prism: {
        theme: prismThemes.github,
        darkTheme: prismThemes.dracula,
        // `prisma` is deliberately absent: Prism ships no Prisma grammar, so
        // requesting it fails the build. Prisma blocks are tagged as `js`-style
        // or plain text instead.
        additionalLanguages: ['bash', 'json'],
      },
    }),
};

export default config;
