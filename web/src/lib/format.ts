const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** ₦ with a magnitude suffix: ₦1.24trn, ₦845.2bn, ₦12.4m */
export function naira(v: number | null | undefined, digits = 1): string {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  const a = Math.abs(v);
  const sign = v < 0 ? "−" : "";
  if (a >= 1e12) return `${sign}₦${(a / 1e12).toFixed(2)}trn`;
  if (a >= 1e9) return `${sign}₦${(a / 1e9).toFixed(digits)}bn`;
  if (a >= 1e6) return `${sign}₦${(a / 1e6).toFixed(digits)}m`;
  if (a >= 1e3) return `${sign}₦${Math.round(a).toLocaleString("en-NG")}`;
  return `${sign}₦${a.toFixed(0)}`;
}

export function usd(v: number | null | undefined): string {
  if (v === null || v === undefined) return "—";
  if (v >= 1e9) return `$${(v / 1e9).toFixed(2)}bn`;
  return `$${(v / 1e6).toFixed(1)}m`;
}

export const pct = (v: number | null | undefined, digits = 0) =>
  v === null || v === undefined ? "—" : `${(v * 100).toFixed(digits)}%`;

export const num = (v: number | null | undefined) =>
  v === null || v === undefined ? "—" : Math.round(v).toLocaleString("en-NG");

/** "2026-08" -> "Aug 2026" */
export function month(m: string, short = false): string {
  const [y, mm] = m.split("-");
  return short ? `${MONTHS[+mm - 1]} ’${y.slice(2)}` : `${MONTHS[+mm - 1]} ${y}`;
}

/** ["2025-09", …, "2026-08"] -> "Sep 2025–Aug 2026" (or "Jan–Dec 2026" within one year). */
export function span(months: string[]): string {
  const [a, b] = [months[0], months[months.length - 1]];
  return a.slice(0, 4) === b.slice(0, 4) ? `${MONTHS[+a.slice(5) - 1]}–${month(b)}` : `${month(a)}–${month(b)}`;
}

/** "2026-06-30" -> "30 Jun 2026" */
export function date(d: string): string {
  const [y, m, day] = d.slice(0, 10).split("-");
  return `${+day} ${MONTHS[+m - 1]} ${y}`;
}

export function quarter(d: string): string {
  const [y, m] = d.split("-");
  return `Q${Math.ceil(+m / 3)} ${y}`;
}

/** Named formatters, so server components can tell client charts how to print values. */
export const FORMATS = {
  naira: (v: number) => naira(v),
  naira0: (v: number) => naira(v, 0),
  naira1: (v: number) => naira(v, 1),
  pct: (v: number) => pct(v),
  usd: (v: number) => usd(v),
};
export type FormatKey = keyof typeof FORMATS;

/** "2026-Q2" -> "Jan–Jun 2026" (reports are cumulative from January). */
export function ytdLabel(period: string): string {
  const [y, q] = period.split("-Q");
  const end = ["Mar", "Jun", "Sep", "Dec"][+q - 1];
  return `Jan–${end} ${y}`;
}
