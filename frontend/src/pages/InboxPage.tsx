import { useId, useMemo, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { CircleCheck, RotateCcw, StickyNote } from "lucide-react";

import {
  useCategories,
  useCategorizeMovement,
  useCreateRule,
  useMarkSmallExpense,
  useUpdateMovementNote,
  useMovements,
  useResetMovementCategory,
  useStatements,
  type Category,
  type Movement,
} from "../api/queries";
import { CategoryTag } from "../components/CategoryTag";
import { Button, CategorySelect, EmptyState, ErrorNotice, Field, PageHeader, Panel, SkeletonRows, inputClass } from "../components/ui";
import { categoryPath } from "../lib/categories";
import { formatCLP, formatPeriod, formatShortDate } from "../lib/format";

const ORIGIN_LABELS: Record<string, string> = {
  manual: "Clasificado a mano",
  regla_usuario: "Clasificado por tu regla",
  regla_base: "Clasificado por regla base",
};

export function InboxPage() {
  const [params, setParams] = useSearchParams();
  const statementParam = params.get("cartola");
  const statementId = statementParam ? Number(statementParam) : undefined;
  const showAll = params.get("ver") === "todos";

  const statements = useStatements();
  const categories = useCategories();
  const movements = useMovements({ statementId, uncategorized: !showAll });

  const [openId, setOpenId] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function updateParam(key: string, value: string | null) {
    const next = new URLSearchParams(params);
    if (value === null) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
    setOpenId(null);
  }

  return (
    <>
      <PageHeader
        title="Bandeja"
        description="Los movimientos que ninguna regla reconoce. Clasifícalos y crea una regla: el próximo mes se clasificarán solos."
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div role="group" aria-label="Qué movimientos ver" className="flex rounded-md border border-line bg-surface p-0.5">
          <FilterButton active={!showAll} onClick={() => updateParam("ver", null)}>
            Sin clasificar
          </FilterButton>
          <FilterButton active={showAll} onClick={() => updateParam("ver", "todos")}>
            Todos
          </FilterButton>
        </div>
        <select
          aria-label="Cartola"
          value={statementParam ?? ""}
          onChange={(event) => updateParam("cartola", event.target.value || null)}
          className={`${inputClass} w-auto`}
        >
          <option value="">Todas las cartolas</option>
          {statements.data?.map((statement) => (
            <option key={statement.id} value={statement.id}>
              {formatPeriod(statement.period_start, statement.period_end)} · N° {statement.statement_number}
            </option>
          ))}
        </select>
      </div>

      {notice && (
        <div role="status" className="mb-4 flex items-center gap-2.5 rounded-lg bg-success-wash px-4 py-2.5 text-sm">
          <CircleCheck aria-hidden className="size-4 shrink-0 text-success" />
          <p className="flex-1">{notice}</p>
          <button type="button" onClick={() => setNotice(null)} className="text-ink-2 hover:text-ink">
            Cerrar
          </button>
        </div>
      )}

      <Panel>
        {(movements.isPending || categories.isPending) && <SkeletonRows rows={6} />}
        {movements.isError && (
          <div className="p-4">
            <ErrorNotice error={movements.error} onRetry={() => movements.refetch()} />
          </div>
        )}
        {categories.isError && (
          <div className="p-4">
            <ErrorNotice error={categories.error} onRetry={() => categories.refetch()} />
          </div>
        )}
        {movements.data && categories.data && movements.data.length === 0 && (
          showAll ? (
            <EmptyState icon={<CircleCheck />} title="No hay movimientos">
              Sube una cartola en <Link to="/cartolas" className="text-accent underline underline-offset-4">Cartolas</Link> para
              empezar.
            </EmptyState>
          ) : (
            <EmptyState icon={<CircleCheck />} title="Bandeja en cero">
              Todo está clasificado. Cuando importes otra cartola, lo que ninguna regla reconozca aparecerá aquí.
            </EmptyState>
          )
        )}
        {movements.data && categories.data && movements.data.length > 0 && (
          <ul className="divide-y divide-line">
            {movements.data.map((movement) => (
              <MovementRow
                key={movement.id}
                movement={movement}
                categories={categories.data}
                pending={showAll ? [] : movements.data}
                open={openId === movement.id}
                onToggle={() => setOpenId(openId === movement.id ? null : movement.id)}
                onDone={(message) => {
                  setOpenId(null);
                  setNotice(message);
                }}
              />
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}

function FilterButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`h-8 rounded px-3 text-sm transition-colors duration-150 ${active ? "bg-panel font-medium text-ink" : "text-ink-2 hover:text-ink"}`}
    >
      {children}
    </button>
  );
}

function MovementRow({
  movement,
  categories,
  pending,
  open,
  onToggle,
  onDone,
}: {
  movement: Movement;
  categories: Category[];
  pending: Movement[];
  open: boolean;
  onToggle: () => void;
  onDone: (message: string) => void;
}) {
  const panelId = useId();
  const isAbono = movement.type === "abono";

  return (
    <li className={open ? "bg-panel/40" : ""}>
      {/* Toda la fila abre el panel con el mouse; para el teclado, el control es el tag (el clic del tag sube hasta aquí). */}
      <div
        onClick={onToggle}
        className="grid cursor-pointer grid-cols-[4.5rem_minmax(0,1fr)_auto_7.5rem] items-center gap-4 px-4 py-3 transition-colors duration-150 hover:bg-panel/60"
      >
        <span className="text-sm text-ink-2 tabular-nums">{formatShortDate(movement.date)}</span>
        <span className="min-w-0">
          <span className="flex items-center gap-2">
            <span className="truncate text-sm">{movement.description}</span>
            {movement.is_small_expense && (
              <span className="shrink-0 rounded bg-panel px-1.5 py-px text-xs text-ink-2">Hormiga</span>
            )}
          </span>
          {movement.categorized_by && (
            <span className="block truncate text-xs text-ink-2">
              {ORIGIN_LABELS[movement.categorized_by] ?? movement.categorized_by}
            </span>
          )}
          {movement.note && (
            <span className="mt-0.5 flex items-center gap-1.5 text-xs text-ink" title={movement.note}>
              <StickyNote aria-hidden className="size-3 shrink-0 text-ink-2" />
              <span className="sr-only">Nota: </span>
              <span className="truncate">{movement.note}</span>
            </span>
          )}
        </span>
        <CategoryTag
          categoryId={movement.category_id}
          categories={categories}
          aria-expanded={open}
          aria-controls={panelId}
          aria-label={`${
            movement.category_id === null ? "Sin clasificar" : categoryPath(movement.category_id, categories)
          }. Cambiar la categoría de ${movement.description}`}
        />
        <span className="text-right text-sm tabular-nums">
          {isAbono ? "+" : ""}
          {formatCLP(movement.amount)}
        </span>
      </div>
      {open && (
        <div id={panelId} className="border-t border-line px-4 pt-4 pb-5">
          {movement.type === "cargo" && <SmallExpenseSwitch movement={movement} />}
          <NoteEditor movement={movement} />
          <ClassifyForm movement={movement} categories={categories} pending={pending} onDone={onDone} />
        </div>
      )}
    </li>
  );
}

function ClassifyForm({
  movement,
  categories,
  pending,
  onDone,
}: {
  movement: Movement;
  categories: Category[];
  pending: Movement[];
  onDone: (message: string) => void;
}) {
  const ids = { category: useId(), pattern: useId() };
  const [categoryId, setCategoryId] = useState<number | null>(movement.category_id);
  // Si ya tiene categoría, lo más común es corregir solo este; si no tiene, conviene crear una regla.
  const alreadyCategorized = movement.category_id !== null;
  const [mode, setMode] = useState<"rule" | "once">(alreadyCategorized ? "once" : "rule");
  const [pattern, setPattern] = useState(movement.description);

  const categorize = useCategorizeMovement();
  const createRule = useCreateRule();
  const reset = useResetMovementCategory();
  const mutation = mode === "rule" ? createRule : categorize;

  const normalized = pattern.trim().toUpperCase();
  const patternValid = normalized.length > 0 && movement.description.toUpperCase().includes(normalized);
  const alsoMatches = useMemo(
    () =>
      patternValid
        ? pending.filter((other) => other.id !== movement.id && other.description.toUpperCase().includes(normalized)).length
        : 0,
    [pending, movement.id, normalized, patternValid],
  );
  // "Solo este movimiento" con la misma categoría que ya tiene no cambia nada.
  const unchanged = mode === "once" && categoryId === movement.category_id;
  const canSubmit = categoryId !== null && !unchanged && (mode === "once" || patternValid);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (categoryId === null) return;
    const name = categoryPath(categoryId, categories);
    if (mode === "once") {
      categorize.mutate(
        { movementId: movement.id, categoryId },
        { onSuccess: () => onDone(`Movimiento ${alreadyCategorized ? "movido a" : "clasificado en"} ${name}.`) },
      );
    } else {
      createRule.mutate(
        { pattern: normalized, category_id: categoryId, movement_id: movement.id },
        {
          onSuccess: (result) =>
            onDone(
              `Regla «${result.rule.pattern}» → ${name}. ${
                result.updated_movements === 1 ? "1 movimiento cambió" : `${result.updated_movements} movimientos cambiaron`
              } de categoría.`,
            ),
        },
      );
    }
  }

  return (
    <form onSubmit={submit} className="grid max-w-2xl gap-5">
      <Field label="Categoría" htmlFor={ids.category}>
        <CategorySelect id={ids.category} categories={categories} value={categoryId} onChange={setCategoryId} />
      </Field>

      <fieldset className="grid gap-2.5">
        <legend className="mb-1 text-sm font-medium">¿A qué se aplica?</legend>
        <ModeOption checked={mode === "rule"} onChange={() => setMode("rule")} title="Crear una regla">
          Este movimiento y todos los que contengan el texto, incluso los de meses anteriores (salvo los que corregiste a mano).
        </ModeOption>
        <ModeOption checked={mode === "once"} onChange={() => setMode("once")} title="Solo este movimiento">
          Para casos que no se repiten, como un pago por WEBPAY. Ninguna regla lo volverá a cambiar.
        </ModeOption>
      </fieldset>

      {mode === "rule" && (
        <Field
          label="Texto que reconoce la regla"
          htmlFor={ids.pattern}
          hint={
            patternValid ? (
              <>
                Recorta lo que identifica al comercio, sin comuna ni país.
                {alsoMatches > 0 && (
                  <strong className="ml-1 font-medium text-ink">
                    También clasificará {alsoMatches === 1 ? "otro movimiento" : `otros ${alsoMatches} movimientos`} de la bandeja.
                  </strong>
                )}
              </>
            ) : (
              <span className="text-danger">El texto tiene que aparecer en la descripción del movimiento.</span>
            )
          }
        >
          <input
            id={ids.pattern}
            value={pattern}
            onChange={(event) => setPattern(event.target.value)}
            aria-invalid={!patternValid}
            spellCheck={false}
            className={`${inputClass} font-mono uppercase`}
          />
          <p className="text-sm text-ink-2">
            <Highlight text={movement.description} match={patternValid ? normalized : ""} />
          </p>
        </Field>
      )}

      {mutation.isError && <ErrorNotice error={mutation.error} />}
      {reset.isError && <ErrorNotice error={reset.error} />}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="primary" disabled={!canSubmit} loading={mutation.isPending}>
          {mode === "rule" ? "Crear regla" : alreadyCategorized ? "Cambiar categoría" : "Clasificar"}
        </Button>
        {movement.categorized_by === "manual" && (
          <Button
            type="button"
            variant="ghost"
            loading={reset.isPending}
            onClick={() =>
              reset.mutate(movement.id, { onSuccess: () => onDone("Listo: las reglas vuelven a decidir este movimiento.") })
            }
          >
            <RotateCcw aria-hidden className="size-4" />
            Volver a automático
          </Button>
        )}
      </div>
    </form>
  );
}

function NoteEditor({ movement }: { movement: Movement }) {
  const inputId = useId();
  const [note, setNote] = useState(movement.note ?? "");
  const [saved, setSaved] = useState(false);
  const save = useUpdateMovementNote();

  const trimmed = note.trim();
  const dirty = trimmed !== (movement.note ?? "");

  function submit(event: FormEvent) {
    event.preventDefault();
    // Una nota vacía se guarda como null: así "sin nota" es siempre lo mismo.
    save.mutate({ movementId: movement.id, note: trimmed || null }, { onSuccess: () => setSaved(true) });
  }

  return (
    <form onSubmit={submit} className="mb-6 max-w-2xl border-b border-line pb-5">
      <Field
        label="Nota"
        htmlFor={inputId}
        hint="Sirve cuando el banco junta varias compras bajo el mismo nombre. Déjala vacía para borrarla."
      >
        <div className="flex gap-2">
          <input
            id={inputId}
            value={note}
            onChange={(event) => {
              setNote(event.target.value);
              setSaved(false);
            }}
            maxLength={200}
            placeholder="Ej.: pan, bebidas y pilas"
            className={inputClass}
          />
          <Button type="submit" disabled={!dirty} loading={save.isPending} className="shrink-0">
            Guardar nota
          </Button>
        </div>
      </Field>
      {saved && !dirty && (
        <p role="status" className="mt-2 text-sm text-success">
          {movement.note ? "Nota guardada." : "Nota borrada."}
        </p>
      )}
      {save.isError && (
        <div className="mt-3">
          <ErrorNotice error={save.error} />
        </div>
      )}
    </form>
  );
}

/** Se guarda apenas se cambia: es una marca aparte de la categoría, no parte del formulario de clasificar. */
function SmallExpenseSwitch({ movement }: { movement: Movement }) {
  const labelId = useId();
  const mark = useMarkSmallExpense();
  const checked = mark.isPending ? !movement.is_small_expense : movement.is_small_expense;

  return (
    <div className="mb-6 max-w-2xl border-b border-line pb-5">
      <div className="flex items-start gap-3">
        <button
          type="button"
          role="switch"
          aria-checked={checked}
          aria-labelledby={labelId}
          disabled={mark.isPending}
          onClick={() => mark.mutate({ movementId: movement.id, isSmallExpense: !movement.is_small_expense })}
          className={`relative mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-150 disabled:opacity-60 ${
            checked ? "bg-accent" : "bg-axis"
          }`}
        >
          <span
            aria-hidden
            className={`size-4 rounded-full bg-surface shadow-[0_1px_2px_rgb(0_0_0/0.2)] transition-transform duration-150 ${
              checked ? "translate-x-4.5" : "translate-x-0.5"
            }`}
          />
        </button>
        <div>
          <p id={labelId} className="text-sm font-medium">
            Gasto hormiga
          </p>
          <p className="text-sm text-ink-2">
            Una compra chica que se repite. Sigue en su categoría y además se suma aparte en el resumen.
          </p>
        </div>
      </div>
      {mark.isError && (
        <div className="mt-3">
          <ErrorNotice error={mark.error} />
        </div>
      )}
    </div>
  );
}

function ModeOption({ checked, onChange, title, children }: { checked: boolean; onChange: () => void; title: string; children: string }) {
  return (
    <label
      className={`flex cursor-pointer gap-3 rounded-md border px-3.5 py-3 transition-colors duration-150 ${
        checked ? "border-accent bg-accent-wash/60" : "border-line bg-surface hover:border-axis"
      }`}
    >
      <input type="radio" checked={checked} onChange={onChange} className="mt-1" />
      <span>
        <span className="block text-sm font-medium">{title}</span>
        <span className="block text-sm text-ink-2">{children}</span>
      </span>
    </label>
  );
}

function Highlight({ text, match }: { text: string; match: string }) {
  const start = match ? text.toUpperCase().indexOf(match) : -1;
  if (start < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, start)}
      <mark className="rounded-sm bg-accent-wash px-0.5 text-ink">{text.slice(start, start + match.length)}</mark>
      {text.slice(start + match.length)}
    </>
  );
}
