import { useId, useRef, useState, type DragEvent } from "react";
import { Link } from "react-router";
import { ChevronRight, CircleCheck, FileText, LoaderCircle, Trash2, TriangleAlert, Upload } from "lucide-react";

import {
  useDeletedStatements,
  useDeleteStatement,
  usePurgeStatement,
  useRestoreStatement,
  useStatements,
  useUploadStatement,
  type ImportResponse,
  type StatementListItem,
} from "../api/queries";
import { Button, EmptyState, ErrorNotice, PageHeader, Panel, SkeletonRows } from "../components/ui";
import { formatCLP, formatPeriod } from "../lib/format";

const deletedOn = new Intl.DateTimeFormat("es-CL", { day: "numeric", month: "short", year: "numeric" });

function periodOf(statement: StatementListItem) {
  return formatPeriod(statement.period_start, statement.period_end);
}

function movementsText(count: number) {
  return count === 1 ? "1 movimiento" : `${count} movimientos`;
}

type Notice = { message: string; undoId?: number };

export function StatementsPage() {
  const statements = useStatements();
  const [notice, setNotice] = useState<Notice | null>(null);
  const restore = useRestoreStatement();

  return (
    <>
      <PageHeader
        title="Cartolas"
        description="Sube la cartola del mes y Summa la categoriza. Todo queda en tu computador."
      />
      <UploadZone />

      <h2 className="mt-12 mb-3 text-sm font-medium text-ink-2">Importadas</h2>

      {notice && (
        <div role="status" className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg bg-success-wash px-4 py-2.5 text-sm">
          <CircleCheck aria-hidden className="size-4 shrink-0 text-success" />
          <p className="flex-1">{notice.message}</p>
          {notice.undoId !== undefined && (
            <button
              type="button"
              disabled={restore.isPending}
              onClick={() =>
                restore.mutate(notice.undoId!, {
                  onSuccess: (statement) => setNotice({ message: `Cartola de ${periodOf(statement)} restaurada.` }),
                })
              }
              className="font-medium text-ink underline underline-offset-4 disabled:opacity-50"
            >
              Deshacer
            </button>
          )}
          <button type="button" onClick={() => setNotice(null)} className="text-ink-2 hover:text-ink">
            Cerrar
          </button>
        </div>
      )}
      {restore.isError && (
        <div className="mb-3">
          <ErrorNotice error={restore.error} />
        </div>
      )}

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
              <StatementRow
                key={statement.id}
                statement={statement}
                onDeleted={() =>
                  setNotice({
                    message: `Cartola de ${periodOf(statement)} borrada. Quedó en «Cartolas borradas».`,
                    undoId: statement.id,
                  })
                }
              />
            ))}
          </ul>
        )}
      </Panel>

      <DeletedStatements onNotice={setNotice} />
    </>
  );
}

function StatementRow({ statement, onDeleted }: { statement: StatementListItem; onDeleted: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const remove = useDeleteStatement();

  if (confirming) {
    return (
      <li className="flex flex-wrap items-center gap-x-4 gap-y-3 bg-danger-wash/60 px-4 py-3.5">
        <div className="min-w-0 flex-1">
          <p className="font-medium">¿Borrar la cartola de {periodOf(statement)}?</p>
          <p className="text-sm text-ink-2">
            Se ocultan sus {movementsText(statement.movement_count)} del resumen y la Bandeja. Podrás restaurarla.
          </p>
          {remove.isError && (
            <div className="mt-2">
              <ErrorNotice error={remove.error} />
            </div>
          )}
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={() => setConfirming(false)} disabled={remove.isPending}>
            Cancelar
          </Button>
          <Button
            variant="danger"
            loading={remove.isPending}
            onClick={() => remove.mutate(statement.id, { onSuccess: onDeleted })}
          >
            Borrar cartola
          </Button>
        </div>
      </li>
    );
  }

  return (
    <li className="flex items-center">
      <Link
        to={`/cartolas/${statement.id}`}
        className="group flex min-w-0 flex-1 items-center gap-4 py-3.5 pr-2 pl-4 transition-colors duration-150 hover:bg-panel/60"
      >
        <div className="min-w-0 flex-1">
          <p className="font-medium first-letter:uppercase">{periodOf(statement)}</p>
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
      <div className="px-2">
        <Button
          variant="ghost"
          aria-label={`Borrar la cartola de ${periodOf(statement)}`}
          onClick={() => {
            remove.reset();
            setConfirming(true);
          }}
        >
          <Trash2 aria-hidden className="size-4" />
        </Button>
      </div>
    </li>
  );
}

function DeletedStatements({ onNotice }: { onNotice: (notice: Notice) => void }) {
  const deleted = useDeletedStatements();
  if (!deleted.data || deleted.data.length === 0) return null;

  return (
    <details className="group mt-10">
      <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-medium text-ink-2 hover:text-ink">
        <ChevronRight aria-hidden className="size-4 transition-transform duration-150 group-open:rotate-90" />
        Cartolas borradas ({deleted.data.length})
      </summary>
      <p className="mt-2 mb-3 max-w-prose text-sm text-ink-2">
        No se muestran ni se suman en ninguna parte, pero conservan sus notas y correcciones. Restáuralas cuando quieras.
      </p>
      <Panel>
        <ul className="divide-y divide-line">
          {deleted.data.map((statement) => (
            <DeletedRow key={statement.id} statement={statement} onNotice={onNotice} />
          ))}
        </ul>
      </Panel>
    </details>
  );
}

function DeletedRow({ statement, onNotice }: { statement: StatementListItem; onNotice: (notice: Notice) => void }) {
  const [confirming, setConfirming] = useState(false);
  const restore = useRestoreStatement();
  const purge = usePurgeStatement();
  const error = restore.error ?? purge.error;

  return (
    <li className={`px-4 py-3.5 ${confirming ? "bg-danger-wash/60" : ""}`}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1">
          {confirming ? (
            <>
              <p className="font-medium">¿Borrar para siempre la cartola de {periodOf(statement)}?</p>
              <p className="text-sm text-ink-2">
                Se eliminan sus {movementsText(statement.movement_count)}, con sus notas y correcciones. No se puede deshacer.
              </p>
            </>
          ) : (
            <>
              <p className="font-medium first-letter:uppercase">{periodOf(statement)}</p>
              <p className="text-sm text-ink-2">
                Cartola N° {statement.statement_number} · {movementsText(statement.movement_count)}
                {statement.deleted_at && ` · borrada el ${deletedOn.format(new Date(statement.deleted_at))}`}
              </p>
            </>
          )}
        </div>
        <div className="flex gap-2">
          {confirming ? (
            <>
              <Button variant="ghost" onClick={() => setConfirming(false)} disabled={purge.isPending}>
                Cancelar
              </Button>
              <Button
                variant="danger"
                loading={purge.isPending}
                onClick={() =>
                  purge.mutate(statement.id, {
                    onSuccess: () => onNotice({ message: `Cartola de ${periodOf(statement)} borrada para siempre.` }),
                  })
                }
              >
                Borrar para siempre
              </Button>
            </>
          ) : (
            <>
              <Button
                loading={restore.isPending}
                onClick={() =>
                  restore.mutate(statement.id, {
                    onSuccess: () => onNotice({ message: `Cartola de ${periodOf(statement)} restaurada.` }),
                  })
                }
              >
                Restaurar
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  purge.reset();
                  setConfirming(true);
                }}
              >
                Borrar definitivamente
              </Button>
            </>
          )}
        </div>
      </div>
      {error && (
        <div className="mt-3">
          <ErrorNotice error={error} />
        </div>
      )}
    </li>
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
