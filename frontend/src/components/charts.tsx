import type { CategorySpend, StatementSummary } from "../api/queries";
import { formatCLP, formatPercent } from "../lib/format";

/*
 * Gráficos del resumen, siguiendo la guía de visualización:
 * - Vistazo: barra segmentada alta (máx. 6 partes), en vez de una dona: se lee mejor de un golpe.
 * - Detalle: barras horizontales ordenadas, un solo color (es una sola serie: el gasto).
 * - Vista de tabla con montos y porcentajes, para que ningún valor dependa del color o del hover.
 */

type Part = { key: string; name: string; amount: number; percent: number; fill: string; ink: string };

const SLOTS = [
  { fill: "var(--series-1)", ink: "#0b0b0b" },
  { fill: "var(--series-2)", ink: "#0b0b0b" },
  { fill: "var(--series-3)", ink: "#0b0b0b" },
  { fill: "var(--series-4)", ink: "#0b0b0b" },
];
const TOP_PARTS = SLOTS.length;

function glanceParts(summary: StatementSummary): Part[] {
  const positive = summary.categories.filter((category) => category.amount > 0);
  const top = positive.slice(0, TOP_PARTS);
  const rest = positive.slice(TOP_PARTS);
  const parts: Part[] = top.map((category, index) => ({
    key: String(category.category_id),
    name: category.name,
    amount: category.amount,
    percent: category.percent,
    ...SLOTS[index],
  }));
  if (rest.length > 0) {
    parts.push({
      key: "rest",
      name: rest.length === 1 ? rest[0].name : `Otras ${rest.length} categorías`,
      amount: rest.reduce((sum, category) => sum + category.amount, 0),
      percent: Math.round(rest.reduce((sum, category) => sum + category.percent, 0) * 10) / 10,
      fill: "var(--series-rest)",
      ink: "#0b0b0b",
    });
  }
  if (summary.uncategorized.amount > 0) {
    parts.push({
      key: "none",
      name: "Sin clasificar",
      amount: summary.uncategorized.amount,
      percent: summary.uncategorized.percent,
      fill: "var(--series-none)",
      ink: "var(--ink)",
    });
  }
  return parts;
}

export function SpendingGlance({ summary }: { summary: StatementSummary }) {
  const parts = glanceParts(summary);
  const total = parts.reduce((sum, part) => sum + part.amount, 0);
  if (total <= 0) return null;

  return (
    <figure>
      <div
        role="img"
        aria-label={parts.map((part) => `${part.name}: ${formatPercent(part.percent)}`).join("; ")}
        className="flex h-7 gap-0.5"
      >
        {parts.map((part) => (
          <div
            key={part.key}
            tabIndex={0}
            aria-label={`${part.name}: ${formatCLP(part.amount)}, ${formatPercent(part.percent)}`}
            className="group relative flex min-w-1 items-center rounded px-2"
            style={{ flexGrow: part.amount, flexBasis: 0, background: part.fill }}
          >
            {part.percent >= 8 && (
              <span className="text-xs font-medium tabular-nums" style={{ color: part.ink }}>
                {formatPercent(part.percent)}
              </span>
            )}
            <Tooltip name={part.name} amount={part.amount} percent={part.percent} />
          </div>
        ))}
      </div>
      <figcaption className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
        {parts.map((part) => (
          <span key={part.key} className="flex items-center gap-2">
            <span aria-hidden className="size-2.5 rounded-sm" style={{ background: part.fill }} />
            {part.name}
            {part.percent < 8 && <span className="text-ink-2 tabular-nums">{formatPercent(part.percent)}</span>}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}

function Tooltip({ name, amount, percent }: { name: string; amount: number; percent: number }) {
  return (
    <span
      role="tooltip"
      className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 hidden -translate-x-1/2 rounded-md border border-line bg-surface px-3 py-2 text-left text-xs whitespace-nowrap text-ink shadow-[0_4px_12px_rgb(0_0_0/0.12)] group-hover:block group-focus-visible:block"
    >
      <span className="block font-medium">{name}</span>
      <span className="text-ink-2 tabular-nums">
        {formatCLP(amount)} · {formatPercent(percent)}
      </span>
    </span>
  );
}

type Row = { key: string; name: string; amount: number; percent: number; level: 0 | 1; muted?: boolean };

function detailRows(summary: StatementSummary): Row[] {
  const rows: (Row & { sortAmount: number; children: Row[] })[] = summary.categories.map((category: CategorySpend) => ({
    key: String(category.category_id),
    name: category.name,
    amount: category.amount,
    percent: category.percent,
    level: 0,
    sortAmount: category.amount,
    children: (category.subcategories ?? []).map((sub) => ({
      key: String(sub.category_id),
      name: sub.name,
      amount: sub.amount,
      percent: sub.percent,
      level: 1,
    })),
  }));
  if (summary.uncategorized.amount > 0) {
    rows.push({
      key: "none",
      name: "Sin clasificar",
      amount: summary.uncategorized.amount,
      percent: summary.uncategorized.percent,
      level: 0,
      muted: true,
      sortAmount: summary.uncategorized.amount,
      children: [],
    });
  }
  return rows
    .sort((a, b) => b.sortAmount - a.sortAmount)
    .flatMap(({ sortAmount: _, children, ...row }) => [row, ...children]);
}

export function SpendingBars({ summary }: { summary: StatementSummary }) {
  const rows = detailRows(summary);
  const max = Math.max(...rows.map((row) => row.amount), 1);

  return (
    <ul className="space-y-1">
      {rows.map((row) => {
        const width = row.amount > 0 ? Math.max((row.amount / max) * 100, 0.5) : 0;
        return (
          <li
            key={row.key}
            tabIndex={0}
            className="group relative grid grid-cols-[minmax(8rem,13rem)_1fr] items-center gap-4 rounded-md px-2 py-1.5 outline-offset-0 hover:bg-panel/60"
          >
            <span className={`truncate text-sm ${row.level === 1 ? "pl-4 text-ink-2" : ""} ${row.muted ? "italic" : ""}`}>
              {row.name}
            </span>
            <span className="flex items-center gap-2.5">
              <span
                className="rounded-r"
                style={{
                  width: `${width}%`,
                  height: row.level === 1 ? 8 : 16,
                  background: row.muted ? "var(--series-rest)" : row.level === 1 ? "var(--bar-sub)" : "var(--bar)",
                }}
              />
              <span className={`shrink-0 text-sm tabular-nums ${row.level === 1 ? "text-ink-2" : ""}`}>{formatCLP(row.amount)}</span>
            </span>
            <Tooltip name={row.name} amount={row.amount} percent={row.percent} />
          </li>
        );
      })}
    </ul>
  );
}

export function SpendingTable({ summary }: { summary: StatementSummary }) {
  const rows = detailRows(summary);
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b border-line text-left text-ink-2">
          <th scope="col" className="py-2 pr-4 font-medium">Categoría</th>
          <th scope="col" className="py-2 pr-4 text-right font-medium">Monto</th>
          <th scope="col" className="py-2 text-right font-medium">% del gasto</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-line">
        {rows.map((row) => (
          <tr key={row.key} className={row.level === 1 ? "text-ink-2" : ""}>
            <th scope="row" className={`py-2 pr-4 text-left font-normal ${row.level === 1 ? "pl-5" : ""} ${row.muted ? "italic" : ""}`}>
              {row.name}
            </th>
            <td className="py-2 pr-4 text-right tabular-nums">{formatCLP(row.amount)}</td>
            <td className="py-2 text-right tabular-nums">{formatPercent(row.percent)}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr className="border-t border-axis font-medium">
          <th scope="row" className="py-2 pr-4 text-left">Total</th>
          <td className="py-2 pr-4 text-right tabular-nums">{formatCLP(summary.total_spent)}</td>
          <td className="py-2 text-right tabular-nums">{formatPercent(100)}</td>
        </tr>
      </tfoot>
    </table>
  );
}
