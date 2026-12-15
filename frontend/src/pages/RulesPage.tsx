import { useState } from "react";
import { Link } from "react-router";
import { ListChecks, Trash2 } from "lucide-react";

import { useCategories, useDeleteRule, useRules, type Rule } from "../api/queries";
import { Button, EmptyState, ErrorNotice, PageHeader, Panel, SkeletonRows } from "../components/ui";
import { categoryPath } from "../lib/categories";

const createdAt = new Intl.DateTimeFormat("es-CL", { day: "numeric", month: "short", year: "numeric" });

export function RulesPage() {
  const rules = useRules();
  const categories = useCategories();
  const remove = useDeleteRule();
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function confirmDelete(rule: Rule) {
    remove.mutate(rule.id, {
      onSuccess: (result) => {
        setConfirmId(null);
        setNotice(
          `Regla «${rule.pattern}» borrada. ${
            result.updated_movements === 1 ? "1 movimiento se recalculó" : `${result.updated_movements} movimientos se recalcularon`
          } con las reglas que quedan.`,
        );
      },
    });
  }

  return (
    <>
      <PageHeader
        title="Reglas"
        description="Tus reglas mandan sobre las reglas base. Si dos reglas calzan con un movimiento, gana la del texto más largo."
      />

      {notice && (
        <p role="status" className="mb-4 rounded-lg bg-success-wash px-4 py-2.5 text-sm">
          {notice}
        </p>
      )}
      {remove.isError && (
        <div className="mb-4">
          <ErrorNotice error={remove.error} />
        </div>
      )}

      <Panel>
        {(rules.isPending || categories.isPending) && <SkeletonRows rows={4} />}
        {rules.isError && (
          <div className="p-4">
            <ErrorNotice error={rules.error} onRetry={() => rules.refetch()} />
          </div>
        )}
        {rules.data?.length === 0 && (
          <EmptyState icon={<ListChecks />} title="Todavía no creas reglas">
            Las reglas se crean desde la{" "}
            <Link to="/bandeja" className="text-accent underline underline-offset-4">
              Bandeja
            </Link>
            , al clasificar un movimiento que se repite cada mes.
          </EmptyState>
        )}
        {rules.data && rules.data.length > 0 && categories.data && (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-left text-ink-2">
                <th scope="col" className="px-4 py-2.5 font-medium">Si la descripción contiene</th>
                <th scope="col" className="px-4 py-2.5 font-medium">Clasificar en</th>
                <th scope="col" className="hidden px-4 py-2.5 font-medium sm:table-cell">Creada</th>
                <th scope="col" className="px-4 py-2.5">
                  <span className="sr-only">Acciones</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rules.data.map((rule) => (
                <tr key={rule.id}>
                  <td className="px-4 py-3 font-mono text-[0.8125rem]">{rule.pattern}</td>
                  <td className="px-4 py-3">{categoryPath(rule.category_id, categories.data)}</td>
                  <td className="hidden px-4 py-3 text-ink-2 tabular-nums sm:table-cell">
                    {createdAt.format(new Date(rule.created_at))}
                  </td>
                  <td className="px-4 py-2 text-right whitespace-nowrap">
                    {confirmId === rule.id ? (
                      <span className="inline-flex items-center gap-2">
                        <Button variant="ghost" onClick={() => setConfirmId(null)} disabled={remove.isPending}>
                          Cancelar
                        </Button>
                        <Button variant="danger" onClick={() => confirmDelete(rule)} loading={remove.isPending}>
                          Borrar regla
                        </Button>
                      </span>
                    ) : (
                      <Button
                        variant="ghost"
                        aria-label={`Borrar la regla ${rule.pattern}`}
                        onClick={() => {
                          remove.reset();
                          setConfirmId(rule.id);
                        }}
                      >
                        <Trash2 aria-hidden className="size-4" />
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
    </>
  );
}
