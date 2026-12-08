const numberFmt = new Intl.NumberFormat('en-GB');
const percentFmt = new Intl.NumberFormat('en-GB', { style: 'percent', maximumFractionDigits: 0 });
const dateFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export function formatNumber(n: number): string {
  return numberFmt.format(n);
}

/** Whole percentages; "<1 %" for small non-zero values (Design.md §5.13). */
export function formatPercent(numerator: number, denominator: number): string {
  if (denominator <= 0) return '';
  const ratio = numerator / denominator;
  if (ratio > 0 && ratio < 0.005) return '<1 %';
  return percentFmt.format(ratio).replace('%', ' %').replace(/\s+%/, ' %');
}

/** "2026-12-07" -> "7 Dec 2026". */
export function formatDate(isoDate: string): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return dateFmt.format(d);
}

export function plural(n: number, one: string, many: string): string {
  return `${formatNumber(n)} ${n === 1 ? one : many}`;
}

export function domainOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

export function isHttpUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}
