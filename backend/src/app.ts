import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env, frontendDir } from './config/env.js';
import { errorHandler } from './middleware/error-handler.middleware.js';
import { createFrontendRouter } from './middleware/frontend.middleware.js';
import { notFoundHandler } from './middleware/not-found.middleware.js';
import { apiRouter } from './routes/index.js';

/** Lo que cambia entre desarrollo y la nube (por defecto, lo de `backend/.env`). */
export interface AppOptions {
  /**
   * Carpeta del frontend compilado. Si viene, Express entrega también las
   * pantallas en la misma dirección que la API; si no, solo la API (desarrollo,
   * con Vite aparte).
   */
  frontendDir?: string | undefined;
  /** Cuántos proxies hay delante (0 en desarrollo, 1 en Render): ver `TRUST_PROXY`. */
  trustProxyHops?: number;
}

/**
 * Construye la aplicación Express, pero NO la levanta.
 *
 * Separar `app.ts` (configuración) de `server.ts` (escuchar un puerto) permite
 * importar la aplicación en las pruebas y hacer peticiones sin abrir un puerto
 * real.
 *
 * @param options Por defecto, lo que dice `backend/.env` (`SERVE_FRONTEND`,
 *   `TRUST_PROXY`); las pruebas pasan sus propios valores.
 * @returns La aplicación lista para `listen()` o para `supertest`.
 */
export function createApp(options: AppOptions = { frontendDir, trustProxyHops: env.TRUST_PROXY }) {
  const app = express();

  // --- Seguridad y parseo ---------------------------------------------------
  app.disable('x-powered-by');
  // trust proxy: detrás de un proxy (Render), `req.ip` es la IP real del
  // visitante y no la del proxy, que es la misma para todos. Es un número de
  // saltos y no `true`: `true` creería lo que el visitante escriba en
  // X-Forwarded-For y le permitiría inventarse otra IP para saltarse el
  // límite de intentos de login.
  app.set('trust proxy', options.trustProxyHops ?? 0);
  // helmet(): cabeceras de seguridad HTTP. La política de contenido (CSP)
  // solo agrega `blob:` donde el sistema lo usa: la vista previa de la imagen
  // del producto (<img>) y la de la factura del pedido (<img> o <iframe> con el
  // PDF). Todo lo demás queda con los valores estrictos de helmet.
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          'img-src': ["'self'", 'data:', 'blob:'],
          'frame-src': ["'self'", 'blob:'],
        },
      },
    }),
  );
  // cors(): solo el frontend indicado puede llamar a la API.
  // `credentials`: el navegador envía la cookie de sesión al frontend autorizado.
  // `exposedHeaders`: el frontend lee el nombre del archivo de las descargas (HU-33).
  app.use(
    cors({
      origin: env.CORS_ORIGIN,
      credentials: true,
      exposedHeaders: ['Content-Disposition'],
    }),
  );
  // JSON en el cuerpo de las peticiones (los formularios vendrán como JSON).
  app.use(express.json());

  // Las respuestas de la API traen datos privados del negocio: el navegador no
  // las guarda, así que «Atrás» tras cerrar sesión no las vuelve a mostrar (HU-15).
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  // --- Rutas ----------------------------------------------------------------
  app.use('/api', apiRouter);

  // --- Pantallas (solo en la nube, con SERVE_FRONTEND=true) ------------------
  if (options.frontendDir !== undefined) {
    app.use(createFrontendRouter(options.frontendDir));
  }

  // --- 404 y errores: SIEMPRE declarados al final ---------------------------
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
