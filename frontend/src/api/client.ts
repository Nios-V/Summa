import createClient from "openapi-fetch";

import type { components, paths } from "./schema";

export type Schemas = components["schemas"];

export const api = createClient<paths>({ baseUrl: "" });

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

type ApiResult<T> = { data?: T; error?: unknown; response: Response };

/** Devuelve los datos de la respuesta o lanza un ApiError con el mensaje que mandó la API. */
export async function unwrap<T>(request: Promise<ApiResult<T>>): Promise<T> {
  const { data, error, response } = await request;
  if (error !== undefined || data === undefined) {
    throw new ApiError(detailOf(error, response), response.status);
  }
  return data;
}

/** Para respuestas sin cuerpo (204): solo lanza un ApiError si la API respondió con error. */
export async function expectOk(request: Promise<{ error?: unknown; response: Response }>): Promise<void> {
  const { error, response } = await request;
  if (error !== undefined || !response.ok) {
    throw new ApiError(detailOf(error, response), response.status);
  }
}

function detailOf(error: unknown, response: Response): string {
  if (error && typeof error === "object" && "detail" in error) {
    const { detail } = error as { detail: unknown };
    if (typeof detail === "string") return detail;
    if (Array.isArray(detail)) {
      const messages = detail.map((item) => (item as { msg?: string }).msg).filter(Boolean);
      if (messages.length > 0) return messages.join(" · ");
    }
  }
  if (response.status >= 500) {
    return "La API tuvo un error inesperado. Revisa los logs del backend.";
  }
  return `La API respondió con el código ${response.status}.`;
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof TypeError) {
    return "No se pudo conectar con la API. Revisa que el backend esté corriendo.";
  }
  return "Algo salió mal. Intenta de nuevo.";
}
