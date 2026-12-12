/**
 * Variables de entorno del frontend.
 *
 * En Vite solo se exponen al navegador las variables con prefijo `VITE_`
 * (ver `frontend/.env.example`). Se leen una sola vez, aquí, para que el resto
 * del código importe una constante tipada y no `import.meta.env` disperso.
 */

/**
 * URL base de la API Express (backend).
 *
 * - Con `VITE_API_URL`, esa (las pruebas E2E la fijan).
 * - En desarrollo (`npm run dev`), `http://localhost:4000`: Vite y la API
 *   corren en puertos distintos.
 * - En el build (`npm run build`), vacía: las pantallas compiladas las entrega
 *   el mismo servidor que la API (`SERVE_FRONTEND=true`, README «Publicar en la
 *   nube»), así que las peticiones van a `/api/...` de la misma dirección.
 *
 * @example
 *   API_BASE_URL === ''  →  fetch('/api/products') va al mismo sitio que la página.
 */
export const API_BASE_URL: string =
  (import.meta.env.VITE_API_URL as string | undefined) ??
  (import.meta.env.PROD ? '' : 'http://localhost:4000');

/**
 * Cómo nombrar al servidor en los mensajes de «no hay conexión». Con la API en
 * la misma dirección (`API_BASE_URL` vacía) se muestra la dirección de la página.
 */
export const API_DISPLAY_URL: string =
  API_BASE_URL === '' ? globalThis.location.origin : API_BASE_URL;
