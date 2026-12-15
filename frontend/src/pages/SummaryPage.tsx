import { useState, type ReactNode } from "react";
import { Link, useParams } from "react-router";
import { ArrowLeft, ChartBar, Inbox, Table2 } from "lucide-react";

import { useSummary } from "../api/queries";
import { SpendingBars, SpendingGlance, SpendingTable } from "../components/charts";
import { EmptyState, ErrorNotice, Panel, SkeletonRows } from "../components/ui";
import { formatCLP, formatPercent, formatPeriod } from "../lib/format";
import { NotFoundPage } from "./NotFoundPage";

export function SummaryPage() {
  const statementId = Number(useParams().statementId);
  if (!Number.isInteger(statementId)) return <NotFoundPage />;
  return <Summary statementId={statementId} />;
}

function Summary({ statementId }: { statementId: number }) {
  const summary = useSummary(statementId);
  const [view, setView] = useState<"chart" | "table">("chart");

  return (
    <>
      <Link to="/cartolas" className="mb-6 inline-flex items-center gap-1.5 text-sm text-ink-2 hover:text-ink">
        <ArrowLeft aria-hidden className="size-4" />
        Cartolas
      </Link>

      {summary.isPending && (
        <Panel>
          <SkeletonRows rows={6} />
        </Panel>
      )}
      {summary.isError && <ErrorNotice error={summary.error} onRetry={() => summary.refetch()} />}

      {summary.data && (
        <>
          <header className="mb-10">
            <p className="text-ink-2">
              <span className="first-letter:uppercase inline-block">
                {formatPeriod(summary.data.statement.period_start, summary.data.statement.period_end)}
              </span>{" "}
              · {summary.data.statement.bank}, {summary.data.statement.product.toLowerCase()}
            </p>
            <h1 className="mt-2 text-lg font-medium">
              Gastaste
              <span className="mt-1 block text-5xl font-semibold tracking-tight">{formatCLP(summary.data.total_spent)}</span>
            </h1>
            <p className="mt-3 max-w-prose text-ink-2">
              Entraron {formatCLP(summary.data.total_income)} y apartaste {formatCLP(summary.data.total_saved)} para ahorro.
              {summary.data.uncategorized_income > 0 && (
                <> Hay {formatCLP(summary.data.uncategorized_income)} en abonos sin clasificar que no cuentan como ingreso.</>
              )}
            </p>
          </header>

          {summary.data.small_expenses.count > 0 && (
            <p className="mb-4 max-w-prose text-sm text-ink-2">
              <span className="font-medium text-ink">Gastos hormiga:</span>{" "}
              {summary.data.small_expenses.count === 1 ? "1 compra" : `${summary.data.small_expenses.count} compras`} por{" "}
              {formatCLP(summary.data.small_expenses.amount)} ({formatPercent(summary.data.small_expenses.percent)} del gasto). Ya
              están sumadas en sus categorías.
            </p>
          )}

          {summary.data.uncategorized.count > 0 && (
            <div className="mb-8 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-line bg-surface px-4 py-3 text-sm">
              <Inbox aria-hidden className="size-4 text-ink-2" />
              <p className="flex-1">
                {summary.data.uncategorized.count} cargos sin clasificar suman {formatCLP(summary.data.uncategorized.amount)} (
                {formatPercent(summary.data.uncategorized.percent)} del gasto).
              </p>
              <Link
                to={`/bandeja?cartola=${statementId}`}
                className="font-medium text-accent underline-offset-4 hover:underline"
              >
                Clasificarlos
              </Link>
            </div>
          )}

          {summary.data.total_spent <= 0 ? (
            <Panel>
              <EmptyState icon={<ChartBar />} title="No hay gastos en esta cartola">
                Cuando haya cargos clasificados como gasto, aquí vas a ver en qué se fueron.
              </EmptyState>
            </Panel>
          ) : (
            <Panel className="p-6">
              <h2 className="mb-4 text-sm font-medium text-ink-2">De un vistazo</h2>
              <SpendingGlance summary={summary.data} />

              <div className="mt-10 mb-4 flex items-center justify-between gap-4">
                <h2 className="text-sm font-medium text-ink-2">Por categoría</h2>
                <div role="group" aria-label="Vista" className="flex rounded-md border border-line p-0.5">
                  <ViewButton active={view === "chart"} onClick={() => setView("chart")} icon={<ChartBar />} label="Gráfico" />
                  <ViewButton active={view === "table"} onClick={() => setView("table")} icon={<Table2 />} label="Tabla" />
                </div>
              </div>
              {view === "chart" ? <SpendingBars summary={summary.data} /> : <SpendingTable summary={summary.data} />}
            </Panel>
          )}
        </>
      )}
    </>
  );
}

function ViewButton({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: ReactNode; label: string }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`flex h-7 items-center gap-1.5 rounded px-2.5 text-xs font-medium transition-colors duration-150 [&>svg]:size-3.5 ${
        active ? "bg-panel text-ink" : "text-ink-2 hover:text-ink"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}
