import { useId, useState, type FormEvent } from "react";
import { Pencil, Tags, Trash2 } from "lucide-react";

import {
  useCategories,
  useCreateCategory,
  useDeleteCategory,
  useUpdateCategory,
  type Category,
  type CategoryType,
} from "../api/queries";
import { Button, EmptyState, ErrorNotice, Field, PageHeader, Panel, SkeletonRows, inputClass } from "../components/ui";
import { TYPE_LABELS, TYPE_ORDER, groupCategories } from "../lib/categories";

const TYPE_HINTS: Record<CategoryType, string> = {
  gasto: "Cuenta en el total gastado del resumen.",
  ingreso: "Sueldos, devoluciones de terceros y otros abonos.",
  ahorro: "Plata que apartas: inversiones, depósitos a plazo.",
  transferencia_interna: "Movimientos entre tus propias cuentas. No cuentan como gasto ni ingreso.",
};

export function CategoriesPage() {
  const categories = useCategories();

  return (
    <>
      <PageHeader
        title="Categorías"
        description="Las categorías base vienen con Summa y no se modifican. Las tuyas puedes renombrarlas, moverlas o borrarlas."
      />

      <div className="grid items-start gap-8 lg:grid-cols-[1fr_20rem]">
        <Panel>
          {categories.isPending && <SkeletonRows rows={8} />}
          {categories.isError && (
            <div className="p-4">
              <ErrorNotice error={categories.error} onRetry={() => categories.refetch()} />
            </div>
          )}
          {categories.data?.length === 0 && (
            <EmptyState icon={<Tags />} title="No hay categorías">
              Las categorías base se cargan cuando arranca el backend. Revisa que esté corriendo.
            </EmptyState>
          )}
          {categories.data && categories.data.length > 0 && (
            <div className="divide-y divide-line">
              {groupCategories(categories.data).map((group) => (
                <section key={group.type} className="px-4 py-4">
                  <h2 className="mb-2 text-sm font-medium text-ink-2">{TYPE_LABELS[group.type]}</h2>
                  <ul className="space-y-1">
                    {group.nodes.map((node) => (
                      <li key={node.id}>
                        <CategoryItem category={node} categories={categories.data} />
                        {node.children.length > 0 && (
                          <ul className="mt-1 mb-2 ml-3 space-y-1 border-l border-line pl-3">
                            {node.children.map((child) => (
                              <li key={child.id}>
                                <CategoryItem category={child} categories={categories.data} />
                              </li>
                            ))}
                          </ul>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </Panel>

        {categories.data && <NewCategoryForm categories={categories.data} />}
      </div>
    </>
  );
}

function CategoryItem({ category, categories }: { category: Category; categories: Category[] }) {
  const [mode, setMode] = useState<"view" | "edit" | "delete">("view");
  const remove = useDeleteCategory();

  if (mode === "edit") {
    return <EditCategoryForm category={category} categories={categories} onClose={() => setMode("view")} />;
  }

  if (mode === "delete") {
    return (
      <div className="my-1 rounded-md bg-danger-wash/60 px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <p className="flex-1 text-sm">
            ¿Borrar <span className="font-medium">«{category.name}»</span>?
          </p>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => setMode("view")} disabled={remove.isPending}>
              Cancelar
            </Button>
            <Button variant="danger" loading={remove.isPending} onClick={() => remove.mutate(category.id)}>
              Borrar categoría
            </Button>
          </div>
        </div>
        {remove.isError && (
          <div className="mt-2">
            <ErrorNotice error={remove.error} />
          </div>
        )}
      </div>
    );
  }

  return (
    <span className="group flex min-h-8 items-center gap-2 text-sm">
      {category.name}
      {!category.is_default && (
        <>
          <span className="rounded bg-accent-wash px-1.5 py-px text-xs text-ink">tuya</span>
          {/* Visibles al pasar el mouse o al llegar con el teclado; en pantallas táctiles, siempre. */}
          <span className="ml-auto flex opacity-0 transition-opacity duration-150 group-hover:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100">
            <button
              type="button"
              aria-label={`Editar ${category.name}`}
              onClick={() => setMode("edit")}
              className="rounded-md p-1.5 text-ink-2 hover:bg-panel hover:text-ink"
            >
              <Pencil aria-hidden className="size-3.5" />
            </button>
            <button
              type="button"
              aria-label={`Borrar ${category.name}`}
              onClick={() => {
                remove.reset();
                setMode("delete");
              }}
              className="rounded-md p-1.5 text-ink-2 hover:bg-panel hover:text-danger"
            >
              <Trash2 aria-hidden className="size-3.5" />
            </button>
          </span>
        </>
      )}
    </span>
  );
}

function EditCategoryForm({
  category,
  categories,
  onClose,
}: {
  category: Category;
  categories: Category[];
  onClose: () => void;
}) {
  const ids = { name: useId(), parent: useId() };
  const [name, setName] = useState(category.name);
  const [parentId, setParentId] = useState<number | null>(category.parent_id);
  const update = useUpdateCategory();

  // Con subcategorías no puede pasar a ser subcategoría: solo hay dos niveles.
  const hasChildren = categories.some((item) => item.parent_id === category.id);
  const parent = categories.find((item) => item.id === parentId);
  const trimmed = name.trim();
  const changed = trimmed !== category.name || parentId !== category.parent_id;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!trimmed) return;
    update.mutate(
      {
        categoryId: category.id,
        ...(trimmed !== category.name && { name: trimmed }),
        ...(parentId !== category.parent_id && { parent_id: parentId }),
      },
      { onSuccess: onClose },
    );
  }

  return (
    <form onSubmit={submit} className="my-1 grid gap-3 rounded-md border border-line bg-page/60 p-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nombre" htmlFor={ids.name}>
          <input
            id={ids.name}
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={60}
            autoComplete="off"
            autoFocus
            className={inputClass}
          />
        </Field>
        <Field
          label="Dentro de"
          htmlFor={ids.parent}
          hint={
            hasChildren
              ? "Tiene subcategorías, así que sigue siendo principal."
              : parent && parent.type !== category.type
                ? `Pasa a ser ${TYPE_LABELS[parent.type].toLowerCase()}, como su nueva categoría.`
                : undefined
          }
        >
          <select
            id={ids.parent}
            value={parentId ?? ""}
            disabled={hasChildren}
            onChange={(event) => setParentId(event.target.value === "" ? null : Number(event.target.value))}
            className={inputClass}
          >
            <option value="">Ninguna (categoría principal)</option>
            {groupCategories(categories).map((group) => (
              <optgroup key={group.type} label={TYPE_LABELS[group.type]}>
                {group.nodes
                  .filter((node) => node.id !== category.id)
                  .map((node) => (
                    <option key={node.id} value={node.id}>
                      {node.name}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </Field>
      </div>
      {update.isError && <ErrorNotice error={update.error} />}
      <div className="flex gap-2">
        <Button type="submit" variant="primary" disabled={!trimmed || !changed} loading={update.isPending}>
          Guardar
        </Button>
        <Button type="button" variant="ghost" onClick={onClose} disabled={update.isPending}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

function NewCategoryForm({ categories }: { categories: Category[] }) {
  const ids = { name: useId(), parent: useId(), type: useId() };
  const [name, setName] = useState("");
  const [parentId, setParentId] = useState<number | null>(null);
  const [type, setType] = useState<CategoryType>("gasto");
  const [created, setCreated] = useState<string | null>(null);
  const create = useCreateCategory();

  const roots = categories.filter((category) => category.parent_id === null);
  const parent = roots.find((category) => category.id === parentId);

  function submit(event: FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    create.mutate(
      parentId === null ? { name: trimmed, type } : { name: trimmed, parent_id: parentId },
      {
        onSuccess: (category) => {
          setCreated(parent ? `${parent.name} › ${category.name}` : category.name);
          setName("");
        },
      },
    );
  }

  return (
    <Panel className="p-5 lg:sticky lg:top-20">
      <h2 className="mb-4 font-medium">Nueva categoría</h2>
      <form onSubmit={submit} className="grid gap-4">
        <Field label="Nombre" htmlFor={ids.name}>
          <input
            id={ids.name}
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setCreated(null);
            }}
            maxLength={60}
            autoComplete="off"
            className={inputClass}
          />
        </Field>
        <Field label="Dentro de" htmlFor={ids.parent} hint={parent ? `Hereda el tipo: ${TYPE_LABELS[parent.type].toLowerCase()}.` : undefined}>
          <select
            id={ids.parent}
            value={parentId ?? ""}
            onChange={(event) => setParentId(event.target.value === "" ? null : Number(event.target.value))}
            className={inputClass}
          >
            <option value="">Ninguna (categoría principal)</option>
            {groupCategories(categories).map((group) => (
              <optgroup key={group.type} label={TYPE_LABELS[group.type]}>
                {group.nodes.map((node) => (
                  <option key={node.id} value={node.id}>
                    {node.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </Field>
        {parentId === null && (
          <Field label="Tipo" htmlFor={ids.type} hint={TYPE_HINTS[type]}>
            <select id={ids.type} value={type} onChange={(event) => setType(event.target.value as CategoryType)} className={inputClass}>
              {TYPE_ORDER.map((option) => (
                <option key={option} value={option}>
                  {TYPE_LABELS[option]}
                </option>
              ))}
            </select>
          </Field>
        )}
        {create.isError && <ErrorNotice error={create.error} />}
        {created && (
          <p role="status" className="text-sm text-success">
            Creaste «{created}».
          </p>
        )}
        <Button type="submit" variant="primary" disabled={!name.trim()} loading={create.isPending}>
          Crear categoría
        </Button>
      </form>
    </Panel>
  );
}
