import { Link } from 'react-router';
import { useData } from '../data/DataContext';
import { DatasetLine, Disclaimer, REPO_URL, TRADEMARK } from '../components/Layout';
import { ExternalAnchor } from '../lib/markdown';
import { ProsePage, Sec } from './Methodology';

export default function AboutPage() {
  const { state } = useData();
  const data = state.status === 'ready' ? state.data : null;
  return (
    <ProsePage
      title="About PQC-Azure"
      toc={[
        { id: 'purpose', label: 'Purpose' },
        { id: 'data', label: 'Data' },
        { id: 'contribute', label: 'Contribute' },
        { id: 'privacy', label: 'Privacy' },
        { id: 'disclaimer', label: 'Disclaimer' },
      ]}
    >
      <Sec id="purpose" title="Purpose">
        <p>
          PQC-Azure is an independent, community-maintained heatmap of the post-quantum cryptography readiness of Microsoft Azure
          services. It helps architects, security engineers and compliance leads see what official Microsoft documentation says
          about quantum-safe cryptography for each service, and links every assessment to that documentation.
        </p>
        <p>
          It is an inventory of documented evidence, not a remediation tool or a current audit. Most services are Unknown because
          the documentation examined does not mention post-quantum cryptography; that does not mean they are unsupported.
        </p>
      </Sec>
      <Sec id="data" title="Data">
        <p>
          {data
            ? `${data.services.length} services in ${data.categories.length} categories, ${data.services.reduce((n, s) => n + s.endpoints.length, 0)} assessed endpoints. `
            : ''}
          The data is static JSON in the{' '}
          <ExternalAnchor href={`${REPO_URL}/tree/main/data`}>data/ folder of the repository</ExternalAnchor>, validated against JSON
          Schemas. The website only displays stored values; see the{' '}
          <Link to="/methodology" className="link">
            Methodology
          </Link>
          .
        </p>
        <DatasetLine />
      </Sec>
      <Sec id="contribute" title="How to contribute">
        <ul>
          <li>
            Report an inaccurate assessment with the <strong>Report a mistake</strong> action on any service, which pre-fills the
            service id, name and dataset version. More ways to get in touch are on the{' '}
            <Link to="/contact" className="link">Contact</Link> page.
          </li>
          <li>
            <ExternalAnchor href={`${REPO_URL}/issues/new?template=new-evidence.yml`}>Submit new evidence</ExternalAnchor> from an
            official Microsoft page, or{' '}
            <ExternalAnchor href={`${REPO_URL}/issues/new?template=missing-service.yml`}>suggest a missing service</ExternalAnchor>.
          </li>
          <li>
            Read <ExternalAnchor href={`${REPO_URL}/blob/main/CONTRIBUTING.md`}>CONTRIBUTING.md</ExternalAnchor> to change the data
            yourself.
          </li>
        </ul>
        <p>Evidence must come from official Microsoft documentation. No license has been chosen for the project yet.</p>
      </Sec>
      <Sec id="privacy" title="Privacy">
        <p>
          The site runs entirely in your browser on GitHub Pages. It has no backend, analytics, tracking or cookies, and loads no
          fonts or scripts from other sites. Your theme and keyboard-shortcut preferences are kept in your browser’s
          local storage, and collapsed categories for the session only.
        </p>
      </Sec>
      <Sec id="disclaimer" title="Disclaimer">
        <Disclaimer />
        <p>{TRADEMARK}</p>
      </Sec>
    </ProsePage>
  );
}
