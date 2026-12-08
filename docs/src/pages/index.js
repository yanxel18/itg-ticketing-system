import clsx from 'clsx';
import Link from '@docusaurus/Link';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import Layout from '@theme/Layout';

import Heading from '@theme/Heading';
import styles from './index.module.css';

// Landing destinations, grouped by what the reader is trying to do. Links here
// must stay in step with the doc slugs — `onBrokenLinks: 'throw'` catches drift.
const PATHS = [
  {
    title: 'Using the system',
    to: '/ui/overview',
    body: 'Sign in, work the ticket queue, track SLAs and read the analytics dashboard.',
  },
  {
    title: 'Integrating',
    to: '/api/graphql',
    body: 'Every GraphQL operation, the permission each one requires, and how errors are reported.',
  },
  {
    title: 'Operating it',
    to: '/operations/installation',
    body: 'Install, configure, secure and run the system, including deployment layouts.',
  },
];

function HomepageHeader() {
  const {siteConfig} = useDocusaurusContext();
  return (
    <header className={clsx('hero hero--primary', styles.heroBanner)}>
      <div className="container">
        <Heading as="h1" className="hero__title">
          {siteConfig.title}
        </Heading>
        <p className="hero__subtitle">{siteConfig.tagline}</p>
        <div className={styles.buttons}>
          <Link className="button button--secondary button--lg" to="/intro">
            Read the overview
          </Link>
          <Link className="button button--success button--lg" to="/getting-started/architecture">
            See the architecture
          </Link>
        </div>
      </div>
    </header>
  );
}

export default function Home() {
  const {siteConfig} = useDocusaurusContext();
  return (
    <Layout
      title="Documentation"
      description="Documentation for the Enterprise ITSM Ticketing System: architecture, user interface, GraphQL API, data model and operations.">
      <HomepageHeader />
      <main>
        <section className={styles.features}>
          <div className="container">
            <div className="row">
              {PATHS.map((p) => (
                <div key={p.to} className={clsx('col col--4', styles.feature)}>
                  <Link to={p.to} className={styles.card}>
                    <h3>{p.title}</h3>
                    <p>{p.body}</p>
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>
    </Layout>
  );
}