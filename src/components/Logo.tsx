/** Original mark: a 3 × 3 grid of rounded squares (heatmap and lattice), in the accent color. */
export function LogoMark({ size = 24 }: { size?: number }) {
  const cells = [];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const strong = (r + c) % 2 === 0;
      cells.push(
        <rect
          key={`${r}${c}`}
          x={1 + c * 8}
          y={1 + r * 8}
          width={6}
          height={6}
          rx={1.6}
          fill="currentColor"
          opacity={strong ? 1 : 0.55}
        />,
      );
    }
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="text-accent" focusable="false">
      {cells}
    </svg>
  );
}

export function Logo() {
  return (
    <span className="inline-flex items-center gap-2">
      <LogoMark />
      <span className="whitespace-nowrap text-[1.0625rem] font-semibold tracking-tight text-fg">PQC-Azure</span>
    </span>
  );
}
