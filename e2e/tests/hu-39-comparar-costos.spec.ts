import { expect, test, type Page } from '@playwright/test';
import { insertUser, withDb } from '../support/db';
import { BACKEND_URL } from '../support/env';
import { saveEvidence } from '../support/evidence';
import { resetCatalog, seedProducts, signInAsOwner } from '../support/fixtures';
import { CAJERO, openAs } from '../support/reports';

/**
 * HU-39 — Comparar el costo de un mismo producto entre proveedores, para
 * decidir a quién comprarle en el próximo pedido. Desde Inventario, con el
 * producto marcado, «⚖ Comparar costos» lista los proveedores activos que lo
 * suministran del costo más bajo al más alto, con el ÚLTIMO costo registrado
 * de cada uno; con un solo proveedor lo dice en vez de una comparación vacía.
 */

test.beforeEach(async ({ page }) => {
  await signInAsOwner(page);
  await resetCatalog();
  await seedProducts([
    {
      code: 'ARR-01',
      name: 'Arroz blanco 1 kg',
      category: 'Granos',
      price: '1350.00',
      cost: '980.00',
      stock: 40,
      supplier: 'Distribuidora Central',
    },
    {
      code: 'CAF-01',
      name: 'Café molido 500 g',
      category: 'Abarrotes',
      price: '4200.00',
      cost: '3100.00',
      stock: 18,
      supplier: 'Distribuidora Central',
    },
  ]);
  // El arroz también lo venden otros dos proveedores, más barato y más caro.
  await withDb(async (client) => {
    const rice = await client.query<{ id: string }>(
      `SELECT id FROM "Product" WHERE code = 'ARR-01'`,
    );

    for (const [name, cost] of [
      ['Comercial del Valle', '950.00'],
      ['Abarrotes La Unión', '1010.50'],
    ] as const) {
      const supplier = await client.query<{ id: string }>(
        `INSERT INTO "Supplier"(id, name, "businessId", "updatedAt")
         SELECT gen_random_uuid(), $1, "businessId", now() FROM "Product" WHERE code = 'ARR-01'
         RETURNING id`,
        [name],
      );

      await client.query(
        `INSERT INTO "SupplierProduct"(id, "supplierId", "productId", "unitCost", "isPreferred", "updatedAt")
         VALUES (gen_random_uuid(), $1, $2, $3, false, now())`,
        [supplier.rows[0]?.id, rice.rows[0]?.id, cost],
      );
    }
  });
});

/** Marca el producto en Inventario y abre «Comparar costos». */
async function compare(page: Page, code: string, name: string) {
  await page.goto('/inventory');
  await page.getByRole('row', { name: new RegExp(code) }).click();
  await page.getByRole('button', { name: '⚖ Comparar costos' }).click();

  return page.getByRole('dialog', { name: `Comparar costos · ${name}` });
}

test('lista los proveedores del costo más bajo al más alto, con cuánto más cuesta cada uno', async ({
  page,
}) => {
  const dialog = await compare(page, 'ARR-01', 'Arroz blanco 1 kg');
  const rows = dialog.getByRole('table', { name: 'Costos por proveedor' }).locator('tbody tr');

  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText('Comercial del Valle');
  await expect(rows.nth(0)).toContainText('Más barato');
  await expect(rows.nth(1)).toContainText('Distribuidora Central');
  await expect(rows.nth(1)).toContainText('Principal');
  await expect(rows.nth(1)).toContainText('+₡30,00');
  await expect(rows.nth(2)).toContainText('Abarrotes La Unión');
  await expect(rows.nth(2)).toContainText('+₡60,50');
  await saveEvidence(page, 'HU-39', 'comparar-costos.png');
});

test('refleja el último costo registrado: una compra directa más barata cambia el orden', async ({
  page,
}) => {
  const { riceId, supplierId } = await withDb(async (client) => {
    const rice = await client.query<{ id: string }>(
      `SELECT id FROM "Product" WHERE code = 'ARR-01'`,
    );
    const supplier = await client.query<{ id: string }>(
      `SELECT id FROM "Supplier" WHERE name = 'Abarrotes La Unión'`,
    );

    return { riceId: rice.rows[0]?.id ?? '', supplierId: supplier.rows[0]?.id ?? '' };
  });
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Costa_Rica' });

  // Abarrotes La Unión le vendió el arroz a ₡900 en la última compra.
  const entry = await page.request.post(`${BACKEND_URL}/api/kardex/products/${riceId}/entries`, {
    data: {
      supplierId,
      invoiceNumber: 'AU-77',
      documentDate: today,
      quantity: 5,
      unitCost: '900.00',
    },
  });

  expect(entry.status()).toBe(201);

  const dialog = await compare(page, 'ARR-01', 'Arroz blanco 1 kg');
  const first = dialog
    .getByRole('table', { name: 'Costos por proveedor' })
    .locator('tbody tr')
    .first();

  await expect(first).toContainText('Abarrotes La Unión');
  await expect(first).toContainText('₡900,00');
  await expect(first).toContainText('Más barato');
});

test('con el mismo costo no hay un «más barato»: dice empate o «Precios iguales»', async ({
  page,
}) => {
  /** Deja el costo de un proveedor del arroz en `cost`. */
  async function setCost(supplier: string, cost: string) {
    await withDb((client) =>
      client.query(
        `UPDATE "SupplierProduct" SET "unitCost" = $2
         WHERE "supplierId" = (SELECT id FROM "Supplier" WHERE name = $1)
           AND "productId" = (SELECT id FROM "Product" WHERE code = 'ARR-01')`,
        [supplier, cost],
      ),
    );
  }

  // Dos empatan en el más bajo y uno cuesta más: es un empate, no dos «más barato».
  await setCost('Comercial del Valle', '980.00');

  let dialog = await compare(page, 'ARR-01', 'Arroz blanco 1 kg');
  let rows = dialog.getByRole('table', { name: 'Costos por proveedor' }).locator('tbody tr');

  await expect(rows.nth(0)).toContainText('Más barato (empate)');
  await expect(rows.nth(1)).toContainText('Más barato (empate)');
  await expect(rows.nth(2)).toContainText('+₡30,50');

  // Todos cuestan lo mismo: «Precios iguales», sin ningún «Más barato».
  await setCost('Abarrotes La Unión', '980.00');
  dialog = await compare(page, 'ARR-01', 'Arroz blanco 1 kg');
  rows = dialog.getByRole('table', { name: 'Costos por proveedor' }).locator('tbody tr');

  await expect(rows).toHaveCount(3);

  for (const index of [0, 1, 2]) {
    await expect(rows.nth(index)).toContainText('Precios iguales');
  }

  await expect(dialog).not.toContainText('Más barato');
});

test('«Usar como principal» abre «Modificar producto» con ese proveedor y nada cambia hasta guardar', async ({
  page,
}) => {
  let dialog = await compare(page, 'ARR-01', 'Arroz blanco 1 kg');

  // El principal no tiene el botón: ya lo es.
  await expect(
    dialog.getByRole('button', { name: 'Usar Distribuidora Central como proveedor principal' }),
  ).toHaveCount(0);
  await dialog
    .getByRole('button', { name: 'Usar Comercial del Valle como proveedor principal' })
    .click();

  const form = page.getByRole('dialog', { name: 'Modificar producto' });

  await expect(dialog).toHaveCount(0);
  await expect(form.getByLabel('Proveedor principal')).toHaveValue(
    await form
      .getByLabel('Proveedor principal')
      .locator('option', { hasText: 'Comercial del Valle' })
      .getAttribute('value')
      .then((value) => value ?? ''),
  );

  // Antes de guardar dice qué va a pasar, y el precio de compra ya es lo que cobra él.
  // Más barato: el aviso es verde y dice cuánto baja por unidad.
  const note = form.getByRole('status');

  await expect(note).toContainText(
    'El precio de compra baja de ₡980,00 a ₡950,00 (₡30,00 menos por unidad), lo que cobra Comercial del Valle.',
  );
  await expect(note).toHaveClass(/alert--success/);
  await expect(form.getByRole('status')).toContainText(
    'Distribuidora Central queda como proveedor secundario, con su costo.',
  );
  await form.getByRole('tab', { name: 'Precios' }).click();
  await expect(form.getByLabel('Precio de compra (₡)')).toHaveValue('950.00');

  // Más caro: amarillo (advertencia, no error). De vuelta al guardado: sin aviso.
  await form.getByRole('tab', { name: 'General' }).click();
  await form.getByLabel('Proveedor principal').selectOption({ label: 'Abarrotes La Unión' });
  await expect(note).toContainText('El precio de compra sube de ₡980,00 a ₡1');
  await expect(note).toContainText('(₡30,50 más por unidad), lo que cobra Abarrotes La Unión.');
  await expect(note).toHaveClass(/alert--warning/);
  await form.getByLabel('Proveedor principal').selectOption({ label: 'Distribuidora Central' });
  await expect(note).toHaveCount(0);

  // Cancelar no cambia nada.
  await form.getByRole('button', { name: 'Cancelar' }).click();
  dialog = await compare(page, 'ARR-01', 'Arroz blanco 1 kg');
  await expect(dialog.getByRole('row', { name: /Distribuidora Central/ })).toContainText(
    'Principal',
  );

  // Al guardar, el nuevo principal es Comercial del Valle.
  await dialog
    .getByRole('button', { name: 'Usar Comercial del Valle como proveedor principal' })
    .click();
  await form.getByRole('button', { name: '✓ Guardar cambios' }).click();
  await expect(form).toHaveCount(0);

  dialog = await compare(page, 'ARR-01', 'Arroz blanco 1 kg');
  await expect(dialog.getByRole('row', { name: /Comercial del Valle/ })).toContainText('Principal');
  await expect(dialog.getByRole('row', { name: /Distribuidora Central/ })).not.toContainText(
    'Principal',
  );
  // Nadie pierde su costo: el nuevo principal sigue en ₡950 y el anterior, ahora
  // secundario, en ₡980.
  await expect(dialog.getByRole('row', { name: /Comercial del Valle/ })).toContainText('₡950,00');
  await expect(dialog.getByRole('row', { name: /Distribuidora Central/ })).toContainText('₡980,00');
});

test('guardar el producto sin tocar el precio no pisa lo que cobra su proveedor', async ({
  page,
}) => {
  // La última compra a Distribuidora Central (principal) fue a ₡900; el producto dice ₡980.
  await withDb((client) =>
    client.query(
      `UPDATE "SupplierProduct" SET "unitCost" = 900
       WHERE "supplierId" = (SELECT id FROM "Supplier" WHERE name = 'Distribuidora Central')
         AND "productId" = (SELECT id FROM "Product" WHERE code = 'ARR-01')`,
    ),
  );

  await page.goto('/inventory');
  await page.getByRole('row', { name: /ARR-01/ }).dblclick();

  const form = page.getByRole('dialog', { name: 'Modificar producto' });

  await form.getByLabel('Nombre del producto').fill('Arroz blanco 1 kg premium');
  await form.getByRole('button', { name: '✓ Guardar cambios' }).click();
  await expect(form).toHaveCount(0);

  const dialog = await compare(page, 'ARR-01', 'Arroz blanco 1 kg premium');

  await expect(dialog.getByRole('row', { name: /Distribuidora Central/ })).toContainText('₡900,00');
});

test('con un solo proveedor lo dice en vez de una comparación vacía', async ({ page }) => {
  const dialog = await compare(page, 'CAF-01', 'Café molido 500 g');

  await expect(dialog.getByRole('status')).toHaveText(
    'Solo Distribuidora Central suministra este producto: no hay con quién comparar.',
  );
  await expect(
    dialog.getByRole('table', { name: 'Costos por proveedor' }).locator('tbody tr'),
  ).toHaveCount(1);
  await saveEvidence(page, 'HU-39', 'un-solo-proveedor.png');
});

test('el Cajero no compara costos (no ve compras)', async ({ browser }) => {
  await insertUser(CAJERO);

  const cajero = await openAs(browser, CAJERO);

  await cajero.page.goto('/inventory');
  await expect(cajero.page.getByRole('row', { name: /ARR-01/ })).toBeVisible();
  await expect(cajero.page.getByRole('button', { name: '⚖ Comparar costos' })).toHaveCount(0);

  const api = await cajero.page.request.get(`${BACKEND_URL}/api/suppliers`);

  expect(api.status()).toBe(403);
  await cajero.context.close();
});
