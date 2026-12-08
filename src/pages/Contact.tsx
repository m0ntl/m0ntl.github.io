import { Bug, Lightbulb, Mail } from 'lucide-react';
import { REPO_URL } from '../components/Layout';
import { ExternalAnchor } from '../lib/markdown';
import { ProsePage, Sec } from './Methodology';

const EMAIL = 'adammontlake@microsoft.com';
const IDEA_MAILTO = `mailto:${EMAIL}?subject=${encodeURIComponent('PQC-Azure: idea or update')}`;
const ICON = { size: 18, strokeWidth: 1.75, 'aria-hidden': true } as const;

export default function ContactPage() {
  return (
    <ProsePage
      title="Contact"
      toc={[
        { id: 'about-me', label: 'About me' },
        { id: 'ideas', label: 'Contact me or share an idea' },
        { id: 'mistakes', label: 'Report a bug or a mistake' },
      ]}
    >
      <Sec id="about-me" title="About me">
        <p>
          Hi, I’m <strong>Adam</strong>, a Solution Architect at Microsoft. I’m interested in everything from math to
          cryptography to implementation, and PQC-Azure is where those interests meet.
        </p>
        <p>
          This is a personal, community-maintained project, not an official Microsoft website (see the disclaimer below).
        </p>
      </Sec>

      <Sec id="ideas" title="Contact me or share an idea">
        <p>
          I’d love to hear from you, and please don’t limit yourself to feature requests for this website. A new
          collaboration idea, a question, or an update on how your own quantum-ready migration is going are all very welcome.
        </p>
        <p className="flex flex-wrap items-center gap-3">
          <a className="btn btn-primary" href={IDEA_MAILTO}>
            <Lightbulb {...ICON} /> Contact me / submit a new idea
          </a>
          <span className="inline-flex items-center gap-1 text-sm">
            <Mail {...ICON} size={16} />
            <a className="link" href={`mailto:${EMAIL}`}>
              {EMAIL}
            </a>
          </span>
        </p>
      </Sec>

      <Sec id="mistakes" title="Report a bug or a mistake">
        <p>
          PQC-Azure is community driven, so mistakes may be present: a wrong assessment, an outdated claim, a broken link or a
          bug on the site. If you find anything, please let me know. We want to improve it together, and every report helps.
        </p>
        <ul>
          <li>
            <strong>On a service:</strong> every service page has a <em>Report a mistake</em> link that pre-fills the service
            and dataset version for you.
          </li>
          <li>
            <strong>Fork and fix it yourself:</strong> <ExternalAnchor href={`${REPO_URL}/fork`}>fork the repository</ExternalAnchor>,
            make the change and raise a pull request. <ExternalAnchor href={`${REPO_URL}/blob/main/CONTRIBUTING.md`}>CONTRIBUTING.md</ExternalAnchor>{' '}
            explains how.
          </li>
          <li>
            <strong>Just tell me:</strong> <a className="link" href={`mailto:${EMAIL}?subject=${encodeURIComponent('PQC-Azure: bug or mistake')}`}>email me</a>{' '}
            or <ExternalAnchor href={`${REPO_URL}/issues/new/choose`}>open an issue on GitHub</ExternalAnchor>.
          </li>
        </ul>
        <p className="flex flex-wrap items-center gap-3">
          <ExternalAnchor href={`${REPO_URL}/issues/new/choose`} className="btn">
            <Bug {...ICON} /> Report a bug or a mistake
          </ExternalAnchor>
        </p>
      </Sec>
    </ProsePage>
  );
}
