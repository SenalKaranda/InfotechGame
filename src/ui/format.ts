export function money(n: number, signed = false): string {
  const sign = n < 0 ? '−' : signed ? '+' : '';
  const a = Math.abs(n);
  const body =
    a >= 1e9 ? `${(a / 1e9).toFixed(2)}B` : a >= 1e6 ? `${(a / 1e6).toFixed(2)}M` : a >= 1e4 ? `${(a / 1e3).toFixed(1)}k` : Math.round(a).toLocaleString('en-US');
  return `${sign}$${body}`;
}

export function pct(x: number, digits = 0): string {
  return `${(x * 100).toFixed(digits)}%`;
}

export function num(x: number, digits = 1): string {
  return x.toFixed(digits);
}

/** Game days → a human duration in working hours/days. */
export function waitText(days: number): string {
  if (days < 0.05) return 'instant';
  if (days < 1) return `${Math.round(days * 8)} work-hours`;
  return `${days.toFixed(1)} days`;
}
