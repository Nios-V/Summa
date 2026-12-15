import type { ButtonHTMLAttributes, CSSProperties } from "react";
import { ChevronDown } from "lucide-react";

import type { Category } from "../api/queries";
import { categoryHue, categoryPath } from "../lib/categories";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  categoryId: number | null;
  categories: Category[];
};

/**
 * Tag con la categoría de un movimiento. Es un botón: al hacerle clic se puede cambiar la categoría.
 * El color ayuda a reconocerla de un vistazo, pero el nombre siempre va escrito: varias categorías comparten tono.
 */
export function CategoryTag({ categoryId, categories, className = "", ...props }: Props) {
  const category = categoryId === null ? undefined : categories.find((item) => item.id === categoryId);
  const base = `group inline-flex h-7 max-w-44 items-center gap-1.5 rounded-full px-2.5 text-xs transition-colors duration-150 ${className}`;
  const chevron = <ChevronDown aria-hidden className="size-3.5 shrink-0 text-ink-2 opacity-60 group-hover:opacity-100" />;

  if (!category) {
    return (
      <button
        type="button"
        {...props}
        className={`${base} border border-dashed border-axis text-ink-2 hover:border-ink-2 hover:text-ink`}
      >
        <span className="truncate">Sin clasificar</span>
        {chevron}
      </button>
    );
  }

  return (
    <button
      type="button"
      title={categoryPath(category.id, categories)}
      {...props}
      style={{ "--tag": `var(--cat-${categoryHue(category, categories)})` } as CSSProperties}
      className={`${base} category-tag text-ink`}
    >
      <span aria-hidden className="size-2 shrink-0 rounded-full bg-(--tag)" />
      <span className="truncate">{category.name}</span>
      {chevron}
    </button>
  );
}
