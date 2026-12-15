const clp = new Intl.NumberFormat("es-CL", {
  style: "currency",
  currency: "CLP",
  maximumFractionDigits: 0,
});

const percentNumber = new Intl.NumberFormat("es-CL", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

const shortDate = new Intl.DateTimeFormat("es-CL", { day: "numeric", month: "short" });
const monthYear = new Intl.DateTimeFormat("es-CL", { month: "long", year: "numeric" });
const longDate = new Intl.DateTimeFormat("es-CL", { day: "numeric", month: "long", year: "numeric" });

export function formatCLP(amount: number): string {
  return clp.format(amount);
}

export function formatPercent(value: number): string {
  return `${percentNumber.format(value)} %`;
}

/** "2026-10-05" como fecha local: con new Date("2026-10-05") el huso horario podría mover el día. */
export function parseISODate(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function formatShortDate(value: string): string {
  return shortDate.format(parseISODate(value));
}

/** "octubre de 2026" si el período es un mes completo; si no, "1 de octubre de 2026 al 15 de noviembre de 2026". */
export function formatPeriod(start: string, end: string): string {
  const from = parseISODate(start);
  const to = parseISODate(end);
  const lastDayOfMonth = new Date(from.getFullYear(), from.getMonth() + 1, 0).getDate();
  const wholeMonth =
    from.getDate() === 1 &&
    from.getFullYear() === to.getFullYear() &&
    from.getMonth() === to.getMonth() &&
    to.getDate() === lastDayOfMonth;
  if (wholeMonth) return monthYear.format(from);
  return `${longDate.format(from)} al ${longDate.format(to)}`;
}
