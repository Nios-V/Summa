import type { Category, CategoryType } from "../api/queries";

export const TYPE_LABELS: Record<CategoryType, string> = {
  gasto: "Gasto",
  ingreso: "Ingreso",
  ahorro: "Ahorro",
  transferencia_interna: "Transferencia interna",
};

export const TYPE_ORDER: CategoryType[] = ["gasto", "ingreso", "ahorro", "transferencia_interna"];

export type CategoryNode = Category & { children: Category[] };

/** Agrupa por tipo y, dentro de cada tipo, cada categoría principal con sus subcategorías. */
export function groupCategories(categories: Category[]): { type: CategoryType; nodes: CategoryNode[] }[] {
  const byParent = new Map<number, Category[]>();
  for (const category of categories) {
    if (category.parent_id !== null) {
      byParent.set(category.parent_id, [...(byParent.get(category.parent_id) ?? []), category]);
    }
  }
  const byName = (a: Category, b: Category) => a.name.localeCompare(b.name, "es");

  return TYPE_ORDER.map((type) => ({
    type,
    nodes: categories
      .filter((category) => category.parent_id === null && category.type === type)
      .sort(byName)
      .map((category) => ({ ...category, children: (byParent.get(category.id) ?? []).sort(byName) })),
  })).filter((group) => group.nodes.length > 0);
}

export function categoryPath(categoryId: number, categories: Category[]): string {
  const byId = new Map(categories.map((category) => [category.id, category]));
  const names: string[] = [];
  let current = byId.get(categoryId);
  while (current) {
    names.unshift(current.name);
    current = current.parent_id === null ? undefined : byId.get(current.parent_id);
  }
  return names.join(" › ");
}
