// WCAG contrast of every text/background token pair (Design.md §5.3, §5.4) and the
// colour-vision-deficiency distinctness of the score fills (CIE76 ΔE ≥ 20 under Machado et al. 2009).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './fixtures';

const css = readFileSync(join(ROOT, 'main.css'), 'utf8');

function block(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  const body = css.slice(start, css.indexOf('}', start));
  const out: Record<string, string> = {};
  for (const m of body.matchAll(/(--[\w-]+):\s*([^;]+);/g)) out[m[1]!] = m[2]!.trim();
  return out;
}
const light = block(':root');
const dark = { ...light, ...block("[data-theme='dark']") };

function resolve(theme: Record<string, string>, name: string): string {
  let v = theme[name];
  while (v?.startsWith('var(')) v = theme[v.slice(4, -1)];
  if (!v || !/^#[0-9a-f]{6}$/i.test(v)) throw new Error(`${name} is not a hex color: ${v}`);
  return v;
}

const toRgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const luminance = (hex: string) => {
  const [r, g, b] = toRgb(hex).map(lin) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
};

const pairs: [string, string, number][] = [
  ['--text', '--bg', 4.5],
  ['--text', '--surface', 4.5],
  ['--text', '--surface-raised', 4.5],
  ['--text-muted', '--bg', 4.5],
  ['--text-muted', '--surface', 4.5],
  ['--accent', '--bg', 4.5],
  ['--accent', '--surface', 4.5],
  ['--accent-contrast', '--accent', 4.5],
  ['--text', '--accent-subtle', 4.5],
  ['--border-strong', '--surface', 3],
  ['--focus', '--bg', 3],
  ['--score-5-text', '--score-5', 4.5],
  ['--score-4-text', '--score-4', 4.5],
  ['--score-3-text', '--score-3', 4.5],
  ['--score-2-text', '--score-2', 4.5],
  ['--score-1-text', '--score-1', 4.5],
  ['--score-0-text', '--score-0', 4.5],
  ['--score-unknown-text', '--score-unknown', 4.5],
];

describe('WCAG contrast of design tokens', () => {
  for (const [name, theme] of [['light', light], ['dark', dark]] as const) {
    for (const [fg, bg, min] of pairs) {
      it(`${name}: ${fg} on ${bg} ≥ ${min}:1`, () => {
        expect(contrast(resolve(theme, fg), resolve(theme, bg))).toBeGreaterThanOrEqual(min);
      });
    }
  }
});

// Machado, Oliveira & Fernandes (2009), severity 1.0, applied in linear RGB.
const MACHADO: Record<string, number[][]> = {
  protanopia: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deuteranopia: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritanopia: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
};

function toLab(linRgb: number[]): [number, number, number] {
  const [r, g, b] = linRgb.map((c) => Math.min(1, Math.max(0, c))) as [number, number, number];
  const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}
function simulate(hex: string, m: number[][] | null): [number, number, number] {
  const l = toRgb(hex).map(lin);
  const out = m ? m.map((row) => row[0]! * l[0]! + row[1]! * l[1]! + row[2]! * l[2]!) : l;
  return toLab(out);
}
const deltaE = (a: number[], b: number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);

describe('score colours stay distinguishable with colour vision deficiencies', () => {
  for (const [name, theme] of [['light', light], ['dark', dark]] as const) {
    const fills = ['--score-5', '--score-4', '--score-3', '--score-2', '--score-1', '--score-0', '--score-unknown'].map((t) => [t, resolve(theme, t)] as const);
    for (const [sim, matrix] of [['normal', null], ...Object.entries(MACHADO)] as const) {
      it(`${name} theme, ${sim}: every pair of score fills has ΔE ≥ 20`, () => {
        const failures: string[] = [];
        for (let i = 0; i < fills.length; i++) {
          for (let j = i + 1; j < fills.length; j++) {
            const d = deltaE(simulate(fills[i]![1], matrix as number[][] | null), simulate(fills[j]![1], matrix as number[][] | null));
            if (d < 20) failures.push(`${fills[i]![0]} vs ${fills[j]![0]}: ${d.toFixed(1)}`);
          }
        }
        expect(failures).toEqual([]);
      });
    }
  }
});
