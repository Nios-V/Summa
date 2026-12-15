import { useId, useRef, useState, type DragEvent } from "react";
import { Link } from "react-router";
import { ChevronRight, CircleCheck, FileText, LoaderCircle, TriangleAlert, Upload } from "lucide-react";

import { useStatements, useUploadStatement, type ImportResponse } from "../api/queries";
import { EmptyState, ErrorNotice, PageHeader, Panel, SkeletonRows } from "../components/ui";
import { formatCLP, formatPeriod } from "../lib/format";

export function StatementsPage() {
  const statements = useStatements();

  return (
    <>
      <PageHeader
        title="Cartolas"
        description="Sube la cartola del mes y Summa la categoriza. Todo queda en tu computador."
      />
      <UploadZone />

      <h2 className="mt-12 mb-3 text-sm font-medium text-ink-2">Importadas</h2>
      <Panel>
        {statements.isPending && <SkeletonRows rows={3} />}
        {statements.isError && (
          <div className="p-4">
            <ErrorNotice error={statements.error} onRetry={() => statements.refetch()} />
          </div>
        )}
        {statements.data?.length === 0 && (
          <EmptyState icon={<FileText />} title="Todavía no hay cartolas">
            Cuando subas la primera, aparecerá aquí con su resumen.
          </EmptyState>
        )}
        {statements.data && statements.data.length > 0 && (
          <ul className="divide-y divide-line">
            {statements.data.map((statement) => (
              <li key={statement.id}>
                <Link
                  to={`/cartolas/${statement.id}`}
                  className="group flex items-center gap-4 px-4 py-3.5 transition-colors duration-150 hover:bg-panel/60"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-medium first-letter:uppercase">
                      {formatPeriod(statement.period_start, statement.period_end)}
                    </p>
                    <p className="text-sm text-ink-2">
                      {statement.bank} · {statement.product} · Cartola N° {statement.statement_number}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm tabular-nums">{formatCLP(statement.closing_balance)}</p>
                    <p className="text-xs text-ink-2">saldo final</p>
                  </div>
                  <ChevronRight aria-hidden className="size-4 text-ink-2 transition-transform duration-150 group-hover:translate-x-0.5" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}

function UploadZone() {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const upload = useUploadStatement();

  function send(file: File | undefined) {
    if (!file) return;
    upload.mutate(file);
    if (inputRef.current) inputRef.current.value = "";
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    send(event.dataTransfer.files[0]);
  }

  return (
    <div className="space-y-4">
      <label
        htmlFor={inputId}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`flex cursor-pointer flex-col items-center rounded-lg border border-dashed px-6 py-10 text-center transition-colors duration-150 ${
          dragging ? "border-accent bg-accent-wash" : "border-axis bg-surface hover:border-accent hover:bg-accent-wash/50"
        } ${upload.isPending ? "pointer-events-none opacity-70" : ""}`}
      >
        {upload.isPending ? (
          <LoaderCircle aria-hidden className="mb-3 size-6 animate-spin text-accent" />
        ) : (
          <Upload aria-hidden className="mb-3 size-6 text-accent" />
        )}
        <span className="font-medium">{upload.isPending ? "Leyendo la cartola…" : "Arrastra tu cartola aquí o haz clic para elegirla"}</span>
        <span className="mt-1 text-sm text-ink-2">PDF sin clave. Por ahora: Banco Falabella, cuenta corriente.</span>
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept="application/pdf,.pdf"
          className="sr-only"
          onChange={(event) => send(event.target.files?.[0])}
        />
      </label>

      {upload.isError && <ErrorNotice error={upload.error} />}
      {upload.data && <ImportResult result={upload.data} />}
    </div>
  );
}

function ImportResult({ result }: { result: ImportResponse }) {
  const { statement, movement_count, uncategorized_count, warnings } = result;
  return (
    <Panel className="p-4">
      <div className="flex items-start gap-3">
        <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-success" />
        <div className="min-w-0 flex-1">
          <p className="font-medium">
            Cartola de <span className="first-letter:uppercase">{formatPeriod(statement.period_start, statement.period_end)}</span> importada
          </p>
          <p className="mt-0.5 text-sm text-ink-2">
            {movement_count} movimientos ·{" "}
            {uncategorized_count === 0 ? "todos clasificados" : `${uncategorized_count} sin clasificar`}
          </p>
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm font-medium">
            <Link to={`/cartolas/${statement.id}`} className="text-accent underline-offset-4 hover:underline">
              Ver resumen
            </Link>
            {uncategorized_count > 0 && (
              <Link to={`/bandeja?cartola=${statement.id}`} className="text-accent underline-offset-4 hover:underline">
                Clasificar lo pendiente
              </Link>
            )}
          </div>
        </div>
      </div>
      {warnings.length > 0 && (
        <div className="mt-4 rounded-md bg-warning-wash px-3 py-2.5 text-sm">
          <p className="flex items-center gap-2 font-medium text-warning">
            <TriangleAlert aria-hidden className="size-4" />
            El saldo no cuadra en {warnings.length === 1 ? "un punto" : `${warnings.length} puntos`}
          </p>
          <ul className="mt-1.5 list-disc space-y-0.5 pl-6 text-ink">
            {warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </div>
      )}
    </Panel>
  );
}
