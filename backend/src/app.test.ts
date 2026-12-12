import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from './app.js';

/**
 * Publicación en un solo servidor (README, «Publicar en la nube»): con un
 * frontend compilado, Express entrega las pantallas y la API en la misma
 * dirección; sin él (desarrollo), solo la API. También la política de
 * contenido (CSP) y la IP detrás del proxy de la nube.
 *
 * Se usa un `dist` de mentira en una carpeta temporal: no hace falta compilar
 * el frontend para probar cómo se entrega.
 */

let dist: string;

beforeAll(() => {
  dist = mkdtempSync(join(tmpdir(), 'minisuper-dist-'));
  mkdirSync(join(dist, 'assets'));
  writeFileSync(join(dist, 'index.html'), '<!doctype html><title>MiniSuper</title>');
  writeFileSync(join(dist, 'assets', 'index-abc123.js'), 'console.log(1);');
  writeFileSync(join(dist, 'favicon.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
});

afterAll(() => {
  rmSync(dist, { recursive: true, force: true });
});

describe('pantallas en el mismo servidor (SERVE_FRONTEND)', () => {
  it('entrega index.html en cualquier ruta de pantalla, sin guardarlo en caché', async () => {
    const app = createApp({ frontendDir: dist });

    for (const path of ['/', '/inventory', '/reports/sales']) {
      const response = await request(app).get(path).expect(200);

      expect(response.text).toContain('<title>MiniSuper</title>');
      expect(response.headers['cache-control']).toBe('no-cache');
    }
  });

  it('entrega los archivos compilados; los de /assets se guardan un año', async () => {
    const app = createApp({ frontendDir: dist });

    const script = await request(app).get('/assets/index-abc123.js').expect(200);
    expect(script.headers['cache-control']).toBe('public, max-age=31536000, immutable');

    const icon = await request(app).get('/favicon.svg').expect(200);
    expect(icon.headers['cache-control']).toBe('no-cache');
  });

  it('una ruta de la API que no existe sigue respondiendo 404 en JSON, no la pantalla', async () => {
    const app = createApp({ frontendDir: dist });

    for (const path of ['/api', '/api/no-existe']) {
      const response = await request(app).get(path).expect(404);

      expect(response.headers['content-type']).toContain('application/json');
    }
  });

  it('solo GET y HEAD reciben la pantalla: un POST a una ruta de pantalla es 404', async () => {
    const app = createApp({ frontendDir: dist });

    await request(app).post('/inventory').expect(404);
  });

  it('sin frontend compilado (desarrollo) no entrega pantallas: las entrega Vite', async () => {
    const app = createApp({ frontendDir: undefined });

    const response = await request(app).get('/inventory').expect(404);
    expect(response.headers['content-type']).toContain('application/json');
  });
});

describe('política de contenido (CSP)', () => {
  it('permite blob: solo en imágenes y marcos (vistas previas de producto y factura)', async () => {
    const response = await request(createApp({ frontendDir: dist })).get('/');
    const csp = String(response.headers['content-security-policy']);

    expect(csp).toContain("img-src 'self' data: blob:");
    expect(csp).toContain("frame-src 'self' blob:");
    // Los scripts siguen limitados a los del propio sistema.
    expect(csp).toContain("script-src 'self'");
    expect(csp).not.toMatch(/script-src[^;]*blob:/);
  });
});

describe('IP del visitante detrás de un proxy (TRUST_PROXY)', () => {
  it('confía en un número fijo de proxies, nunca en cualquier X-Forwarded-For', () => {
    expect(createApp({ trustProxyHops: 1 }).get('trust proxy')).toBe(1);
    expect(createApp({ trustProxyHops: 0 }).get('trust proxy')).toBe(0);
    expect(createApp({}).get('trust proxy')).toBe(0);
  });
});
