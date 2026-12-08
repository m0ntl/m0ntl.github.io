// UI-owned visual encodings (icons), keyed by data vocabulary values (Design.md §5.3, §5.6, §12).
// Labels and definitions always come from meta.json vocabularies, never from here.
import type { LucideIcon } from 'lucide-react';
import {
  Ban,
  Boxes,
  CalendarClock,
  ChartColumn,
  CircleCheck,
  CircleQuestionMark,
  Clapperboard,
  Cloud,
  Code,
  Container,
  Contrast,
  Cpu,
  Database,
  FileBadge,
  FileCheck,
  FileQuestionMark,
  FileX,
  FingerprintPattern,
  FlaskConical,
  Folder,
  Gauge,
  GitBranch,
  Glasses,
  Globe,
  HardDrive,
  KeyRound,
  Layers,
  Link,
  Lock,
  LockKeyhole,
  Minus,
  Monitor,
  MonitorSmartphone,
  Network,
  OctagonX,
  RadioTower,
  Route,
  Server,
  Shield,
  ShieldCheck,
  Signature,
  Smartphone,
  Sparkles,
  Truck,
  Wifi,
  Workflow,
  Wrench,
} from 'lucide-react';
import type { ScoreKey } from '../data/types';

export const SCORE_ICONS: Record<ScoreKey, LucideIcon> = {
  '5': ShieldCheck,
  '4': CircleCheck,
  '3': Wrench,
  '2': Contrast,
  '1': OctagonX,
  '0': Ban,
  unknown: CircleQuestionMark,
  'not-applicable': Minus,
};

/** Short symbol shown when a badge is reduced to its number or state (Overview density). */
export const SCORE_SYMBOL: Record<ScoreKey, string> = {
  '5': '5',
  '4': '4',
  '3': '3',
  '2': '2',
  '1': '1',
  '0': '0',
  unknown: '?',
  'not-applicable': '–',
};

export const STATUS_ICONS: Record<string, LucideIcon> = {
  'pq-hybrid-documented': FileCheck,
  'classical-only-documented': FileX,
  'not-documented': FileQuestionMark,
  'not-applicable': Minus,
  mixed: Layers,
};

export const FACET_ICONS: Record<string, LucideIcon> = {
  publicEndpoint: Globe,
  privateEndpoint: Lock,
  vnetIntegration: Network,
  serviceEndpoints: Route,
  otherExposure: RadioTower,
};

export const FUNCTION_ICONS: Record<string, LucideIcon> = {
  'key-exchange': KeyRound,
  signature: Signature,
  certificates: FileBadge,
  'cryptographic-api': Code,
  'symmetric-encryption': LockKeyhole,
};

export const PROVIDER_ICONS: Record<string, LucideIcon> = {
  service: Server,
  'other-service': Link,
  'operating-system': Monitor,
};

export const BADGE_ICONS = { preview: FlaskConical, planned: CalendarClock } as const;

/** Category id -> generic icon. Unmapped categories use CATEGORY_FALLBACK_ICON. */
export const CATEGORY_ICONS: Record<string, LucideIcon> = {
  'ai-machine-learning': Sparkles,
  analytics: ChartColumn,
  compute: Cpu,
  containers: Container,
  databases: Database,
  'developer-tools': Code,
  devops: GitBranch,
  'hybrid-multicloud': Cloud,
  identity: FingerprintPattern,
  integration: Workflow,
  'internet-of-things': Wifi,
  'management-and-governance': Gauge,
  media: Clapperboard,
  migration: Truck,
  'mixed-reality': Glasses,
  mobile: Smartphone,
  networking: Network,
  security: Shield,
  storage: HardDrive,
  'virtual-desktop-infrastructure': MonitorSmartphone,
  web: Globe,
};

export const CATEGORY_FALLBACK_ICON: LucideIcon = Folder;
export const GENERIC_GROUP_ICON: LucideIcon = Boxes;

export function categoryIcon(id: string): LucideIcon {
  return CATEGORY_ICONS[id] ?? CATEGORY_FALLBACK_ICON;
}
