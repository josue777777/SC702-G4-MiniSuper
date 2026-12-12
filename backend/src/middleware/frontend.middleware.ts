import express, { Router } from 'express';
import { join } from 'node:path';

/**
 * Entrega las pantallas ya compiladas (`frontend/dist`) desde el mismo servidor
 * que la API, para publicar el sistema en la nube con una sola dirección
 * (README, «Publicar en la nube»). No responde a ninguna historia de usuario:
 * es infraestructura para que la sesión (HU-11) funcione fuera de `localhost`.
 *
 * Por qué una sola dirección: la cookie de sesión es `SameSite=Strict`, y el
 * navegador solo la devuelve si la página y la API son del mismo sitio. Con
 * pantallas y API en dominios distintos, el login entraría y saldría de
 * inmediato.
 *
 * Qué entrega:
 *   - los archivos que existen (`/assets/index-3f2a.js`, `/favicon.svg`…);
 *   - para cualquier otra ruta que no sea de la API (`/inventory`, `/sales`…),
 *     `index.html`: la aplicación es de una sola página y React Router decide
 *     qué pantalla mostrar. Por eso un F5 en `/inventory` no da 404.
 * Lo de `/api` nunca pasa por aquí: una ruta de API inexistente sigue
 * respondiendo el 404 en JSON de `notFoundHandler`.
 *
 * Caché: lo de `/assets/` lleva una huella en el nombre (cambia en cada build),
 * así que el navegador lo guarda un año sin preguntar. `index.html` no se
 * guarda: tras publicar una versión nueva, el siguiente F5 ya la trae.
 *
 * @param dir Carpeta del frontend compilado (la que contiene `index.html`).
 * @returns Router para montar con `app.use()` después de las rutas de la API.
 * @example
 *   app.use('/api', apiRouter);
 *   app.use(createFrontendRouter('/ruta/al/frontend/dist'));
 */
export function createFrontendRouter(dir: string): Router {
  const router = Router();
  const indexFile = join(dir, 'index.html');

  router.use(
    express.static(dir, {
      index: false,
      setHeaders(res, filePath) {
        res.setHeader(
          'Cache-Control',
          filePath.includes(`${join(dir, 'assets')}`)
            ? 'public, max-age=31536000, immutable'
            : 'no-cache',
        );
      },
    }),
  );

  router.use((req, res, next) => {
    const isPageRequest = req.method === 'GET' || req.method === 'HEAD';
    const isApi = req.path === '/api' || req.path.startsWith('/api/');

    if (!isPageRequest || isApi) {
      next();
      return;
    }

    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(indexFile);
  });

  return router;
}
