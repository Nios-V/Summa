import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, expectOk, unwrap, type Schemas } from "./client";

export type Statement = Schemas["StatementOut"];
export type StatementListItem = Schemas["StatementListItem"];
export type StatementSummary = Schemas["StatementSummary"];
export type CategorySpend = Schemas["CategorySpend"];
export type ImportResponse = Schemas["ImportResponse"];
export type Movement = Schemas["MovementOut"];
export type Category = Schemas["CategoryOut"];
export type CategoryType = Category["type"];
export type Rule = Schemas["RuleOut"];

export type MovementFilters = { statementId?: number; uncategorized?: boolean };

// Las claves comparten prefijos para invalidar en grupo:
// ["statements"] refresca la lista de cartolas y todos los resúmenes.
export const keys = {
  statements: ["statements"] as const,
  deletedStatements: ["statements", "deleted"] as const,
  summary: (statementId: number) => ["statements", statementId, "summary"] as const,
  movements: (filters: MovementFilters = {}) => ["movements", filters] as const,
  categories: ["categories"] as const,
  rules: ["rules"] as const,
};

export function useStatements() {
  return useQuery({
    queryKey: keys.statements,
    queryFn: () => unwrap(api.GET("/api/statements")),
  });
}

export function useSummary(statementId: number) {
  return useQuery({
    queryKey: keys.summary(statementId),
    queryFn: () =>
      unwrap(
        api.GET("/api/statements/{statement_id}/summary", {
          params: { path: { statement_id: statementId } },
        }),
      ),
  });
}

export function useMovements(filters: MovementFilters = {}) {
  return useQuery({
    queryKey: keys.movements(filters),
    queryFn: () =>
      unwrap(
        api.GET("/api/movements", {
          params: {
            query: { statement_id: filters.statementId, uncategorized: filters.uncategorized },
          },
        }),
      ),
  });
}

export function useCategories() {
  return useQuery({
    queryKey: keys.categories,
    queryFn: () => unwrap(api.GET("/api/categories")),
    staleTime: 60_000,
  });
}

export function useRules() {
  return useQuery({
    queryKey: keys.rules,
    queryFn: () => unwrap(api.GET("/api/rules")),
  });
}

/** Lo que cambia la categoría de un movimiento afecta la bandeja y los resúmenes. */
function useInvalidateMovements() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["movements"] }),
      queryClient.invalidateQueries({ queryKey: keys.statements }),
    ]);
}

export function useUploadStatement() {
  const invalidate = useInvalidateMovements();
  return useMutation({
    mutationFn: (file: File) =>
      unwrap(
        api.POST("/api/statements", {
          // El esquema describe el archivo como string; en multipart va el File tal cual.
          body: { file: file as unknown as string },
          bodySerializer: () => {
            const form = new FormData();
            form.append("file", file);
            return form;
          },
        }),
      ),
    onSuccess: invalidate,
  });
}

export function useCategorizeMovement() {
  const invalidate = useInvalidateMovements();
  return useMutation({
    mutationFn: ({ movementId, categoryId }: { movementId: number; categoryId: number }) =>
      unwrap(
        api.PATCH("/api/movements/{movement_id}", {
          params: { path: { movement_id: movementId } },
          body: { category_id: categoryId },
        }),
      ),
    onSuccess: invalidate,
  });
}

/** Marca o desmarca un cargo como gasto hormiga. No cambia su categoría. */
export function useMarkSmallExpense() {
  const invalidate = useInvalidateMovements();
  return useMutation({
    mutationFn: ({ movementId, isSmallExpense }: { movementId: number; isSmallExpense: boolean }) =>
      unwrap(
        api.PATCH("/api/movements/{movement_id}", {
          params: { path: { movement_id: movementId } },
          body: { is_small_expense: isSmallExpense },
        }),
      ),
    onSuccess: invalidate,
  });
}

/** Guarda la nota de un movimiento; null la borra. */
export function useUpdateMovementNote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ movementId, note }: { movementId: number; note: string | null }) =>
      unwrap(
        api.PATCH("/api/movements/{movement_id}", {
          params: { path: { movement_id: movementId } },
          body: { note },
        }),
      ),
    // La nota no cambia montos: basta con refrescar los movimientos, no los resúmenes.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["movements"] }),
  });
}

export function useResetMovementCategory() {
  const invalidate = useInvalidateMovements();
  return useMutation({
    mutationFn: (movementId: number) =>
      unwrap(
        api.DELETE("/api/movements/{movement_id}/category", {
          params: { path: { movement_id: movementId } },
        }),
      ),
    onSuccess: invalidate,
  });
}

export function useCreateRule() {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateMovements();
  return useMutation({
    mutationFn: (body: { pattern: string; category_id: number; movement_id?: number }) =>
      unwrap(api.POST("/api/rules", { body })),
    onSuccess: () => Promise.all([invalidate(), queryClient.invalidateQueries({ queryKey: keys.rules })]),
  });
}

export function useDeleteRule() {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateMovements();
  return useMutation({
    mutationFn: (ruleId: number) =>
      unwrap(api.DELETE("/api/rules/{rule_id}", { params: { path: { rule_id: ruleId } } })),
    onSuccess: () => Promise.all([invalidate(), queryClient.invalidateQueries({ queryKey: keys.rules })]),
  });
}

export function useCreateCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { name: string; parent_id?: number; type?: CategoryType }) =>
      unwrap(api.POST("/api/categories", { body })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.categories }),
  });
}

export function useDeletedStatements() {
  return useQuery({
    queryKey: keys.deletedStatements,
    queryFn: () => unwrap(api.GET("/api/statements", { params: { query: { deleted: true } } })),
  });
}

/** Borrado lógico: la cartola pasa a "Cartolas borradas". */
export function useDeleteStatement() {
  const invalidate = useInvalidateMovements();
  return useMutation({
    mutationFn: (statementId: number) =>
      unwrap(api.DELETE("/api/statements/{statement_id}", { params: { path: { statement_id: statementId } } })),
    onSuccess: invalidate,
  });
}

export function useRestoreStatement() {
  const invalidate = useInvalidateMovements();
  return useMutation({
    mutationFn: (statementId: number) =>
      unwrap(api.POST("/api/statements/{statement_id}/restore", { params: { path: { statement_id: statementId } } })),
    onSuccess: invalidate,
  });
}

/** Borrado definitivo: solo para cartolas que ya están en "Cartolas borradas". */
export function usePurgeStatement() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (statementId: number) =>
      expectOk(
        api.DELETE("/api/statements/{statement_id}/permanent", { params: { path: { statement_id: statementId } } }),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.deletedStatements }),
  });
}

/** Renombrar o mover una categoría cambia nombres en la bandeja, las reglas y los resúmenes. */
function useInvalidateCategories() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: keys.categories }),
      queryClient.invalidateQueries({ queryKey: keys.statements }),
    ]);
}

export function useUpdateCategory() {
  const invalidate = useInvalidateCategories();
  return useMutation({
    mutationFn: ({ categoryId, ...body }: { categoryId: number; name?: string; parent_id?: number | null }) =>
      unwrap(api.PATCH("/api/categories/{category_id}", { params: { path: { category_id: categoryId } }, body })),
    onSuccess: invalidate,
  });
}

export function useDeleteCategory() {
  const invalidate = useInvalidateCategories();
  return useMutation({
    mutationFn: (categoryId: number) =>
      expectOk(api.DELETE("/api/categories/{category_id}", { params: { path: { category_id: categoryId } } })),
    onSuccess: invalidate,
  });
}
