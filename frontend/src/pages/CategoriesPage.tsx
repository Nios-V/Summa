import { useId, useState, type FormEvent } from "react";
import { Tags } from "lucide-react";

import { useCategories, useCreateCategory, type Category, type CategoryType } from "../api/queries";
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
        description="Las categorías base vienen con Summa. Puedes agregar las tuyas y subcategorías dentro de cualquiera."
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
                        <CategoryName category={node} />
                        {node.children.length > 0 && (
                          <ul className="mt-1 mb-2 ml-3 space-y-1 border-l border-line pl-3">
                            {node.children.map((child) => (
                              <li key={child.id}>
                                <CategoryName category={child} />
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

function CategoryName({ category }: { category: Category }) {
  return (
    <span className="flex items-center gap-2 py-0.5 text-sm">
      {category.name}
      {!category.is_default && <span className="rounded bg-accent-wash px-1.5 py-px text-xs text-ink">tuya</span>}
    </span>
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
