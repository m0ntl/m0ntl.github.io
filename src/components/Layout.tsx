import { useEffect, useState } from 'react';
import { NavLink, Link, useLocation } from 'react-router';
import * as Dialog from '@radix-ui/react-dialog';
import * as Dropdown from '@radix-ui/react-dropdown-menu';
import { Check, GitBranch, Keyboard, Menu, Monitor, Moon, Sun, X, Info } from 'lucide-react';
import { Logo } from './Logo';
import { ExternalAnchor } from '../lib/markdown';
import { setShortcutsEnabled, useIsLarge, useShortcutsEnabled, useTheme, type ThemePref } from '../lib/hooks';
import { useData } from '../data/DataContext';
import { formatDate } from '../lib/format';

export const REPO_URL = 'https://github.com/m0ntl/m0ntl.github.io';

const NAV = [
  { to: '/', label: 'Services', end: true },
  { to: '/statistics', label: 'Statistics' },
  { to: '/methodology', label: 'Methodology' },
  { to: '/glossary', label: 'Glossary' },
  { to: '/about', label: 'About' },
  { to: '/contact', label: 'Contact' },
];

const ICON = { size: 18, strokeWidth: 1.75, 'aria-hidden': true } as const;

function ThemeMenu() {
  const [pref, setPref] = useTheme();
  const options: { id: ThemePref; label: string; Icon: typeof Sun }[] = [
    { id: 'light', label: 'Light', Icon: Sun },
    { id: 'dark', label: 'Dark', Icon: Moon },
    { id: 'system', label: 'System', Icon: Monitor },
  ];
  const Current = options.find((o) => o.id === pref)?.Icon ?? Monitor;
  return (
    <Dropdown.Root>
      <Dropdown.Trigger className="btn btn-ghost btn-icon" aria-label={`Theme: ${pref}`}>
        <Current {...ICON} />
      </Dropdown.Trigger>
      <Dropdown.Portal>
        <Dropdown.Content className="popover min-w-40 p-1" align="end" sideOffset={6}>
          <Dropdown.Label className="eyebrow px-3 py-2">Theme</Dropdown.Label>
          <Dropdown.RadioGroup value={pref} onValueChange={(v) => setPref(v as ThemePref)}>
            {options.map(({ id, label, Icon }) => (
              <Dropdown.RadioItem
                key={id}
                value={id}
                className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md px-3 text-sm outline-none data-[highlighted]:bg-accent-subtle"
              >
                <Icon {...ICON} />
                <span className="flex-1">{label}</span>
                <Dropdown.ItemIndicator>
                  <Check {...ICON} />
                </Dropdown.ItemIndicator>
              </Dropdown.RadioItem>
            ))}
          </Dropdown.RadioGroup>
        </Dropdown.Content>
      </Dropdown.Portal>
    </Dropdown.Root>
  );
}

export function ShortcutsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const enabled = useShortcutsEnabled();
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content className="dialog-center p-5" aria-describedby="shortcuts-desc">
          <div className="flex items-start justify-between gap-4">
            <Dialog.Title className="text-lg font-semibold">Keyboard shortcuts</Dialog.Title>
            <Dialog.Close className="btn btn-ghost btn-icon -mr-2 -mt-2" aria-label="Close keyboard shortcuts">
              <X {...ICON} />
            </Dialog.Close>
          </div>
          <p id="shortcuts-desc" className="mt-1 text-sm text-muted">
            Single-character shortcuts never act while you type in a field or use a menu.
          </p>
          <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            <dt><kbd className="chip">/</kbd></dt>
            <dd>Open and focus Search services</dd>
            <dt><kbd className="chip">Enter</kbd></dt>
            <dd>In search: open the only matching service</dd>
            <dt><kbd className="chip">←</kbd> <kbd className="chip">→</kbd> <kbd className="chip">↑</kbd> <kbd className="chip">↓</kbd></dt>
            <dd>Move between tiles in a heatmap group</dd>
            <dt><kbd className="chip">Home</kbd> <kbd className="chip">End</kbd></dt>
            <dd>First or last tile in the group</dd>
            <dt><kbd className="chip">[</kbd> <kbd className="chip">]</kbd></dt>
            <dd>Previous or next service in an open assessment</dd>
            <dt><kbd className="chip">Esc</kbd></dt>
            <dd>Close the assessment, drawer, menu or tooltip</dd>
          </dl>
          <label className="mt-5 flex min-h-11 cursor-pointer items-center gap-3 text-sm">
            <input
              type="checkbox"
              className="checkbox"
              checked={enabled}
              onChange={(e) => setShortcutsEnabled(e.target.checked)}
            />
            Enable single-character shortcuts (<kbd>/</kbd>, <kbd>[</kbd> and <kbd>]</kbd>)
          </label>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function Header() {
  // The inline navigation needs 1024 px; narrower screens use the menu drawer.
  const inlineNav = useIsLarge();
  const [menuOpen, setMenuOpen] = useState(false);
  const [keysOpen, setKeysOpen] = useState(false);
  const location = useLocation();
  useEffect(() => setMenuOpen(false), [location.pathname]);

  const navLinks = (vertical: boolean) =>
    NAV.map((n) => (
      <NavLink
        key={n.to}
        to={n.to}
        end={n.end}
        className={({ isActive }) =>
          `inline-flex min-h-11 items-center rounded-md px-3 text-sm font-medium ${
            isActive ? 'bg-accent-subtle text-fg' : 'text-fg hover:bg-accent-subtle'
          } ${vertical ? 'w-full' : ''}`
        }
      >
        {n.label}
      </NavLink>
    ));

  return (
    <header role="banner" className="sticky top-0 z-30 border-b border-line bg-bg/95 backdrop-blur no-print" style={{ height: 56 }}>
      <div className="mx-auto flex h-14 max-w-[1600px] items-center gap-2 px-3 sm:px-4">
        <Link to="/" className="inline-flex min-h-11 items-center rounded-md pr-1" aria-label="PQC-Azure, Services home">
          <Logo />
        </Link>
        <span className="hidden text-xs font-medium text-muted lg:inline">Independent community project</span>
        <div className="flex-1" />
        {inlineNav ? (
          <nav aria-label="Main" className="flex items-center gap-1">
            {navLinks(false)}
            <ExternalAnchor href={REPO_URL} className="inline-flex min-h-11 items-center gap-1 rounded-md px-3 text-sm font-medium text-fg hover:bg-accent-subtle">
              <GitBranch {...ICON} /> GitHub
            </ExternalAnchor>
          </nav>
        ) : null}
        <button type="button" className="btn btn-ghost btn-icon" onClick={() => setKeysOpen(true)} aria-label="Keyboard shortcuts">
          <Keyboard {...ICON} />
        </button>
        <ThemeMenu />
        {!inlineNav && (
          <Dialog.Root open={menuOpen} onOpenChange={setMenuOpen}>
            <Dialog.Trigger className="btn btn-ghost btn-icon" aria-label="Menu">
              <Menu {...ICON} />
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="overlay" />
              <Dialog.Content className="drawer-right p-4" style={{ width: 'min(320px, 100vw)' }} aria-describedby={undefined}>
                <div className="flex items-center justify-between">
                  <Dialog.Title className="font-semibold">Menu</Dialog.Title>
                  <Dialog.Close className="btn btn-ghost btn-icon" aria-label="Close menu">
                    <X {...ICON} />
                  </Dialog.Close>
                </div>
                <nav aria-label="Main" className="mt-2 flex flex-col gap-1">
                  {navLinks(true)}
                  <ExternalAnchor href={REPO_URL} className="inline-flex min-h-11 items-center gap-1 rounded-md px-3 text-sm font-medium text-fg hover:bg-accent-subtle">
                    <GitBranch {...ICON} /> GitHub repository
                  </ExternalAnchor>
                </nav>
                <p className="mt-4 text-xs font-medium text-muted">Independent community project</p>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        )}
      </div>
      <ShortcutsDialog open={keysOpen} onOpenChange={setKeysOpen} />
    </header>
  );
}

export const DISCLAIMER_P1 =
  'PQC-Azure is an independent, community-maintained project created by Microsoft technology enthusiasts. It is not an official Microsoft website and is not affiliated with, endorsed by, or maintained by Microsoft Corporation.';
export const DISCLAIMER_P2 =
  'Information is provided for educational and informational purposes only. Cryptographic capabilities and service readiness may change over time. Always verify current product capabilities using official Microsoft documentation before making security or architecture decisions.';
export const TRADEMARK =
  'Microsoft, Azure, and related product names are trademarks of the Microsoft group of companies.';
export const SCOPE_NOTE =
  'Scores describe documented paths, not a guarantee for the whole service. Unknown does not mean unsupported.';

export function Disclaimer() {
  return (
    <div className="card flex gap-3 p-4 text-sm text-fg">
      <Info size={20} strokeWidth={1.75} aria-hidden="true" className="mt-0.5 flex-none text-accent" />
      <div>
        <p className="font-semibold">Disclaimer</p>
        <p className="mt-1">{DISCLAIMER_P1}</p>
        <p className="mt-2">{DISCLAIMER_P2}</p>
        <p className="mt-2" data-testid="scope-note">
          {SCOPE_NOTE}
        </p>
      </div>
    </div>
  );
}

export function DatasetLine({ className = '' }: { className?: string }) {
  const { state } = useData();
  if (state.status !== 'ready') return null;
  const d = state.data.meta.dataset;
  return (
    <p className={`text-sm text-muted ${className}`}>
      Catalog retrieved <time dateTime={d.catalogRetrievedOn}>{formatDate(d.catalogRetrievedOn)}</time> · Dataset{' '}
      <span className="tabular">{d.datasetVersion}</span> · Scoring <span className="tabular">{d.scoringVersion}</span>
    </p>
  );
}

export function Footer() {
  return (
    <footer role="contentinfo" className="mt-12 border-t border-line bg-bg">
      <div className="mx-auto grid max-w-[1600px] gap-4 px-4 py-8">
        <Disclaimer />
        <p className="text-sm text-fg">{TRADEMARK}</p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <DatasetLine />
          <ExternalAnchor href={REPO_URL} className="link text-sm">
            GitHub repository
          </ExternalAnchor>
          <Link to="/methodology" className="link text-sm">
            Methodology
          </Link>
          <Link to="/contact" className="link text-sm">
            Contact
          </Link>
        </div>
      </div>
    </footer>
  );
}
