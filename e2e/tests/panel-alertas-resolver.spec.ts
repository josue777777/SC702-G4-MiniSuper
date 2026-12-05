import { expect, test } from '@playwright/test';
import { withDb } from '../support/db';
import { saveEvidence } from '../support/evidence';
import { resetCatalog, seedProducts, signInAsOwner, stockOf } from '../support/fixtures';

/**
 * Las alertas del panel llevan a resolverlas (HU-08, HU-09, HU-23, HU-38):
 * cada producto de «Vencidos y por vencer» tiene «− Egreso», que abre
 * Movimientos con ese producto y ese lote ya elegidos; cada producto de
 * «Stock bajo» tiene «Pedir», que abre la sugerencia de pedido en su
 * proveedor. Nada se guarda desde el panel: se confirma allá.
 */

test.beforeEach(async ({ page }) => {
  await signInAsOwner(page);
  await resetCatalog();
});

/** Día de hoy en Costa Rica más `days` días, `YYYY-MM-DD`. */
function inDays(days: number): string {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Costa_Rica' });
  const date = new Date(`${today}T12:00:00Z`);

  date.setUTCDate(date.getUTCDate() + days);

  return date.toISOString().slice(0, 10);
}

/** Deja al producto con estos lotes (antes de subir el stock, como una entrega). */
async function seedLots(
  code: string,
  lots: { lotNumber: string; days: number; quantity: number }[],
): Promise<void> {
  await withDb(async (client) => {
    const product = await client.query<{ id: string }>(`SELECT id FROM "Product" WHERE code = $1`, [
      code,
    ]);
    const id = product.rows[0]?.id ?? '';

    for (const lot of lots) {
      await client.query(
        `INSERT INTO "ProductLot"(id, "productId", "lotNumber", "expirationDate", quantity, "receivedQuantity")
         VALUES (gen_random_uuid(), $1, $2, $3, $4, $4)`,
        [id, lot.lotNumber, inDays(lot.days), lot.quantity],
      );
    }

    await client.query(`UPDATE "Product" SET stock = $2 WHERE id = $1`, [
      id,
      lots.reduce((sum, lot) => sum + lot.quantity, 0),
    ]);
  });
}

test('«− Egreso» de un lote vencido abre Movimientos con ese lote y saca todo lo que queda', async ({
  page,
}) => {
  await seedProducts([
    {
      code: 'LEC-01',
      name: 'Leche entera 1 L',
      category: 'Lácteos',
      price: '900.00',
      cost: '650.00',
      stock: 0,
      supplier: null,
      perishable: true,
    },
  ]);
  // Un lote vencido y otro lejano: el egreso tiene que elegir el vencido.
  await seedLots('LEC-01', [
    { lotNumber: 'L-VIEJO', days: -2, quantity: 6 },
    { lotNumber: 'L-NUEVO', days: 60, quantity: 12 },
  ]);

  await page.goto('/');
  await page.getByRole('button', { name: 'Ver vencidos' }).click();
  const list = page.getByRole('dialog', { name: 'Vencidos y por vencer' });
  await saveEvidence(page, 'PANEL', 'alerta-vencidos-con-egreso.png');
  await list.getByRole('link', { name: 'Egreso de Leche entera 1 L, lote L-VIEJO' }).click();

  await expect(page).toHaveURL(/\/movimientos\?.*egreso=1/);
  const exit = page.getByRole('dialog', { name: 'Egreso · LEC-01 Leche entera 1 L' });
  await expect(exit.getByLabel('Lote')).toHaveValue(/.+/);
  await expect(exit.getByLabel('Lote').locator('option:checked')).toContainText('L-VIEJO');
  await expect(exit.getByLabel('Cantidad')).toHaveValue('6');

  // «Cancelar» vuelve al panel, sin sacar nada.
  await exit.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page).toHaveURL(/\/$/);
  expect(await stockOf('LEC-01')).toBe(18);

  // Otra vez, y ahora se guarda: sale el lote vencido y la alerta desaparece.
  await page.getByRole('button', { name: 'Ver vencidos' }).click();
  await page
    .getByRole('dialog', { name: 'Vencidos y por vencer' })
    .getByRole('link', { name: 'Egreso de Leche entera 1 L, lote L-VIEJO' })
    .click();
  await exit.getByLabel('N.º documento').fill('ACTA-01');
  await expect(exit.getByLabel('Cantidad')).toHaveValue('6');
  await exit.getByRole('button', { name: 'Guardar egreso' }).click();
  await expect(exit).toHaveCount(0);
  await expect(
    page
      .getByRole('status')
      .filter({ hasText: /egreso/i })
      .first(),
  ).toBeVisible();
  expect(await stockOf('LEC-01')).toBe(12);

  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Ver vencidos' })).toHaveCount(0);
});

test('«Pedir» de stock bajo abre la sugerencia de pedido en el proveedor de ese producto', async ({
  page,
}) => {
  await seedProducts([
    {
      code: 'ARR-01',
      name: 'Arroz 1 kg',
      category: 'Abarrotes',
      price: '1500.00',
      cost: '1000.00',
      stock: 2,
      minStock: 10,
      maxStock: 30,
      supplier: 'Distribuidora Central',
    },
    {
      code: 'FRI-01',
      name: 'Frijoles 1 kg',
      category: 'Abarrotes',
      price: '1400.00',
      cost: '900.00',
      stock: 1,
      minStock: 5,
      supplier: 'Distribuidora Central',
    },
    {
      code: 'MAN-01',
      name: 'Mantequilla 250 g',
      category: 'Lácteos',
      price: '1800.00',
      cost: '1200.00',
      stock: 0,
      minStock: 4,
      supplier: 'Lácteos del Valle',
    },
  ]);

  await page.goto('/');
  await page.getByRole('button', { name: 'Ver productos' }).click();
  const list = page.getByRole('dialog', { name: 'Stock bajo' });
  await saveEvidence(page, 'PANEL', 'alerta-stock-bajo-con-pedir.png');
  await list.getByRole('link', { name: 'Pedir Arroz 1 kg' }).click();

  await expect(page).toHaveURL(/\/orders/);
  const suggestion = page.getByRole('dialog', { name: 'Sugerencia de pedido' });
  await expect(suggestion.getByLabel('Proveedor').locator('option:checked')).toContainText(
    'Distribuidora Central',
  );
  await expect(suggestion.getByLabel('Buscar producto sugerido')).toHaveValue('ARR-01');
  const rows = suggestion.getByRole('table', { name: 'Productos sugeridos' }).locator('tbody tr');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('Arroz 1 kg');

  // De ahí sigue el camino de siempre: «Crear pedido» abre el formulario lleno.
  await suggestion.getByRole('button', { name: /Crear pedido a Distribuidora Central/ }).click();
  await expect(page.getByRole('dialog', { name: 'Nuevo pedido' })).toBeVisible();
});
