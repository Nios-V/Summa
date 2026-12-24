import type { ButtonHTMLAttributes, ReactNode } from "react";
import { CircleAlert, LoaderCircle } from "lucide-react";

import type { Category } from "../api/queries";
import { errorMessage } from "../api/client";
import { TYPE_LABELS, groupCategories } from "../lib/categories";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-accent text-on-accent hover:bg-accent-hover",
  secondary: "bg-surface text-ink border border-line hover:bg-panel",
  ghost: "text-ink-2 hover:bg-panel hover:text-ink",
  danger: "bg-danger text-on-danger hover:opacity-90",
};

export function Button({
  variant = "secondary",
  loading = false,
  className = "",
  children,
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; loading?: boolean }) {
  return (
    <button
      {...props}
      disabled={disabled || loading}
      className={`inline-flex h-9 items-center justify-center gap-2 rounded-md px-3.5 text-sm font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 ${BUTTON_VARIANTS[variant]} ${className}`}
    >
      {loading && <LoaderCircle aria-hidden className="size-4 animate-spin" />}
      {children}
    </button>
  );
}

export function PageHeader({ title, description, actions }: { title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight text-balance">{title}</h1>
        {description && <p className="mt-1.5 max-w-prose text-ink-2">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 gap-2">{actions}</div>}
    </header>
  );
}

export function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-lg border border-line bg-surface ${className}`}>{children}</section>;
}

export function ErrorNotice({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-lg border border-danger/30 bg-danger-wash px-4 py-3 text-sm">
      <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-danger" />
      <p className="flex-1 text-ink">{errorMessage(error)}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="font-medium text-ink underline underline-offset-4">
          Reintentar
        </button>
      )}
    </div>
  );
}

export function EmptyState({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <div className="mb-4 text-ink-2 [&>svg]:size-7">{icon}</div>
      <p className="font-medium">{title}</p>
      {children && <div className="mt-1.5 max-w-sm text-sm text-ink-2">{children}</div>}
    </div>
  );
}

export function SkeletonRows({ rows = 5 }: { rows?: number }) {
  return (
    <div aria-busy="true" aria-label="Cargando" className="divide-y divide-line">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-center gap-4 px-4 py-3.5">
          <div className="h-3.5 w-16 animate-pulse rounded bg-panel" />
          <div className="h-3.5 flex-1 animate-pulse rounded bg-panel" />
          <div className="h-3.5 w-20 animate-pulse rounded bg-panel" />
        </div>
      ))}
    </div>
  );
}

export function CategorySelect({
  categories,
  value,
  onChange,
  id,
  placeholder = "Elige una categoría",
}: {
  categories: Category[];
  value: number | null;
  onChange: (categoryId: number | null) => void;
  id?: string;
  placeholder?: string;
}) {
  return (
    <select
      id={id}
      value={value ?? ""}
      onChange={(event) => onChange(event.target.value === "" ? null : Number(event.target.value))}
      className={inputClass}
    >
      <option value="">{placeholder}</option>
      {groupCategories(categories).map((group) => (
        <optgroup key={group.type} label={TYPE_LABELS[group.type]}>
          {group.nodes.flatMap((node) => [
            <option key={node.id} value={node.id}>
              {node.name}
            </option>,
            ...node.children.map((child) => (
              <option key={child.id} value={child.id}>
                {`${node.name} › ${child.name}`}
              </option>
            )),
          ])}
        </optgroup>
      ))}
    </select>
  );
}

export const inputClass =
  "h-9 w-full rounded-md border border-line bg-surface px-3 text-sm text-ink placeholder:text-ink-2 hover:border-axis focus:border-accent focus:outline-none focus-visible:outline-none focus:ring-2 focus:ring-accent/25";

export function Field({ label, htmlFor, hint, children }: { label: string; htmlFor: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-sm font-medium">
        {label}
      </label>
      {children}
      {hint && <div className="text-xs text-ink-2">{hint}</div>}
    </div>
  );
}
