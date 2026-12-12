import { API_BASE_URL, API_DISPLAY_URL } from '../config/env';
import type { ApiErrorBody } from '../types/api';

/** Error de la capa de servicios: trae el código HTTP y el mensaje del backend. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * Evento que se emite cuando la API responde 401 (sesión vencida o cerrada en
 * otra pestaña). <RequireSession /> lo escucha y lleva al login (HU-11).
 */
export const UNAUTHORIZED_EVENT = 'minisuper:unauthorized';

function notifyIfUnauthorized(status: number): void {
  if (status === 401) {
    window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
  }
}

/**
 * Única función del frontend que usa `fetch`.
 *
 * Centraliza: URL base, cabeceras, parseo de JSON y traducción de los errores
 * `{ error: { message } }` del backend a `ApiError`. Los componentes nunca
 * llaman a `fetch` directamente: llaman a un service
 * (`src/services/*.service.ts`) que usa esta función.
 */
export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;

  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      // La sesión viaja en una cookie HttpOnly: el navegador debe enviarla a la API.
      credentials: 'include',
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers as Record<string, string> | undefined),
      },
    });
  } catch {
    // El backend está apagado o no hay red: es el caso más frecuente en
    // desarrollo, y merece un mensaje útil en pantalla.
    throw new ApiError(
      0,
      import.meta.env.PROD
        ? `No hay conexión con el servidor (${API_DISPLAY_URL}). Revise su conexión a internet.`
        : `No hay conexión con el servidor (${API_DISPLAY_URL}). ¿Está ejecutándose "npm run dev"?`,
    );
  }

  const text = await response.text();
  const payload = text === '' ? null : parseJson(text);

  if (!response.ok) {
    const body = payload as ApiErrorBody | null;

    notifyIfUnauthorized(response.status);
    throw new ApiError(
      response.status,
      body?.error?.message ?? `La petición falló (${response.status}).`,
      body?.error?.details,
    );
  }

  return payload as T;
}

/**
 * Descarga un archivo (Excel, etc.). Los errores llegan como en `apiRequest`
 * (`ApiError` con el mensaje del backend); el nombre sale de `Content-Disposition`.
 */
export async function apiDownload(
  path: string,
  fallbackName: string,
): Promise<{ blob: Blob; fileName: string }> {
  let response: Response;

  try {
    response = await fetch(`${API_BASE_URL}${path}`, { credentials: 'include' });
  } catch {
    throw new ApiError(0, `No hay conexión con el servidor (${API_DISPLAY_URL}).`);
  }

  if (!response.ok) {
    const body = parseJson(await response.text()) as ApiErrorBody | null;

    notifyIfUnauthorized(response.status);
    throw new ApiError(
      response.status,
      body?.error?.message ?? `La descarga falló (${response.status}).`,
    );
  }

  const disposition = response.headers.get('Content-Disposition') ?? '';
  const fileName = /filename="([^"]+)"/.exec(disposition)?.[1] ?? fallbackName;

  return { blob: await response.blob(), fileName };
}

/** GET tipado. Equivale a `apiRequest<T>(path, { method: 'GET' })`. */
export function apiGet<T>(path: string): Promise<T> {
  return apiRequest<T>(path, { method: 'GET' });
}

/** POST tipado con cuerpo JSON (crear un recurso). */
export function apiPost<T>(path: string, body: unknown): Promise<T> {
  return apiRequest<T>(path, { method: 'POST', body: JSON.stringify(body) });
}

/**
 * PATCH tipado. El cuerpo es opcional porque hay acciones que solo cambian el
 * estado del recurso (por ejemplo desactivar un producto, HU-03).
 */
export function apiPatch<T>(path: string, body?: unknown): Promise<T> {
  return apiRequest<T>(path, {
    method: 'PATCH',
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}
