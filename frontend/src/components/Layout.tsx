import { NavLink, Outlet } from "react-router";
import { FileText, Inbox, ListChecks, Tags } from "lucide-react";

import { useMovements } from "../api/queries";

const NAV = [
  { to: "/cartolas", label: "Cartolas", icon: FileText },
  { to: "/bandeja", label: "Bandeja", icon: Inbox },
  { to: "/reglas", label: "Reglas", icon: ListChecks },
  { to: "/categorias", label: "Categorías", icon: Tags },
];

export function Layout() {
  const pending = useMovements({ uncategorized: true });
  const pendingCount = pending.data?.length ?? 0;

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-10 border-b border-line bg-panel/90 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-8 px-6">
          <NavLink to="/cartolas" className="text-[1.05rem] font-semibold tracking-tight">
            Summa
          </NavLink>
          <nav aria-label="Secciones" className="flex items-center gap-1 overflow-x-auto">
            {NAV.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `flex h-9 items-center gap-2 rounded-md px-3 text-sm whitespace-nowrap transition-colors duration-150 ${
                    isActive ? "bg-surface font-medium text-ink shadow-[0_1px_2px_rgb(0_0_0/0.06)]" : "text-ink-2 hover:text-ink"
                  }`
                }
              >
                <Icon aria-hidden className="size-4" />
                {label}
                {to === "/bandeja" && pendingCount > 0 && (
                  <span className="rounded-full bg-accent px-1.5 py-px text-xs font-medium text-on-accent tabular-nums">
                    <span className="sr-only">, pendientes: </span>
                    {pendingCount}
                  </span>
                )}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-6 pt-10 pb-20">
        <Outlet />
      </main>
    </div>
  );
}
