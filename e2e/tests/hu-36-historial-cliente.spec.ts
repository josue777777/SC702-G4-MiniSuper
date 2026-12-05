/** Criterios de HU-36 con navegador, API y PostgreSQL reales. */
import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { withDb } from '../support/db';
import { BACKEND_URL } from '../support/env';
import { apiFiar, apiPay } from '../support/credit';
import { resetCatalog, seedProducts, signInAsOwner } from '../support/fixtures';

/**
 * HU-36 — Historial de compras por cliente: contado y fiados, estados de pago,
 * orden estable, paginación en servidor y detalle reutilizado.
 */

test.beforeEach(async ({ page }) => {
  await signInAsOwner(page);
  await resetCatalog();
  await seedProducts([
    {
      code: 'P001',
      name: 'Café molido 500 g',
      category: 'Bebidas',
      price: '1000.00',
      cost: '600.00',
      stock: 100_000,
      supplier: null,
    },
    {
      code: 'P002',
      name: 'Arroz 1 kg',
      category: 'Granos',
      price: '500.00',
      cost: '300.00',
      stock: 100_000,
      supplier: null,
    },
  ]);
});

async function createCustomer(page: Page, name: string): Promise<string> {
  const response = await page.request.post(`${BACKEND_URL}/api/customers`, {
    data: { name, phone: '' },
  });

  expect(response.status()).toBe(201);
  return ((await response.json()) as { data: { id: string } }).data.id;
}

async function sellForCustomer(
  page: Page,
  customerId: string,
  paymentMethod: 'CASH' | 'CARD',
  items: { code: string; quantity: number }[],
): Promise<{ id: string; number: number }> {
  const products = await Promise.all(
    items.map(async ({ code, quantity }) => {
      const response = await page.request.get(
        `${BACKEND_URL}/api/sales/lookup?code=${encodeURIComponent(code)}`,
      );

      expect(response.status()).toBe(200);
      return {
        productId: ((await response.json()) as { data: { id: string } }).data.id,
        quantity,
      };
    }),
  );
  const response = await page.request.post(`${BACKEND_URL}/api/sales`, {
    data: {
      idempotencyKey: randomUUID(),
      paymentMethod,
      customerId,
      items: products,
      ...(paymentMethod === 'CASH' ? { cashReceived: '5000.00' } : {}),
    },
  });

  expect(response.status()).toBe(201);
  return (await response.json()).data as { id: string; number: number };
}

test('muestra contado y fiados pagados o pendientes, paginados y en orden estable', async ({
  page,
}) => {
  const name = 'Cliente HU-36';
  const customerId = await createCustomer(page, name);
  const cash = await sellForCustomer(page, customerId, 'CASH', [
    { code: 'P001', quantity: 1 },
    { code: 'P002', quantity: 1 },
  ]);
  const card = await sellForCustomer(page, customerId, 'CARD', [{ code: 'P002', quantity: 1 }]);
  const pending = await apiFiar(page.request, customerId, 1);
  const partial = await apiFiar(page.request, customerId, 2);
  const settled = await apiFiar(page.request, customerId, 3);

  expect((await apiPay(page.request, customerId, '500.00', { saleId: partial.id })).status()).toBe(
    201,
  );
  expect((await apiPay(page.request, customerId, '3000.00', { saleId: settled.id })).status()).toBe(
    201,
  );

  const saleIds = [cash.id, card.id, pending.id, partial.id, settled.id];
  await withDb(async (db) => {
    await db.query('UPDATE "Sale" SET "createdAt" = $1 WHERE id = ANY($2::uuid[])', [
      new Date('2026-10-01T18:00:00.000Z'),
      saleIds,
    ]);
  });

  const historyUrl = `${BACKEND_URL}/api/customers/${customerId}/history`;
  const first = await page.request.get(historyUrl);
  expect(first.status()).toBe(200);
  const firstData = (await first.json()).data as {
    sales: { id: string; credit: { status: string } | null }[];
    page: number;
    pageSize: number;
    matchingCount: number;
  };
  const second = await page.request.get(`${historyUrl}?page=2`);
  const secondData = (await second.json()).data as { sales: { id: string }[] };

  expect(first.headers()['cache-control']).toBe('no-store');
  expect(firstData).toMatchObject({ page: 1, pageSize: 4, matchingCount: 5 });
  expect(firstData.sales).toHaveLength(4);
  expect(secondData.sales).toHaveLength(1);
  expect([...firstData.sales, ...secondData.sales].map((sale) => sale.id)).toEqual(
    [...saleIds].sort().reverse(),
  );
  expect(new Set([...firstData.sales, ...secondData.sales].map((sale) => sale.id)).size).toBe(5);

  const cashHistory = await page.request.get(`${historyUrl}?type=CASH`);
  const pendingHistory = await page.request.get(`${historyUrl}?type=CREDIT_PENDING`);
  const settledHistory = await page.request.get(`${historyUrl}?type=CREDIT_SETTLED`);
  expect(
    (await cashHistory.json()).data.sales.map(
      (sale: { paymentMethod: string }) => sale.paymentMethod,
    ),
  ).toEqual(expect.arrayContaining(['CASH', 'CARD']));
  expect(
    (await pendingHistory.json()).data.sales.map(
      (sale: { credit: { status: string } }) => sale.credit.status,
    ),
  ).toEqual(expect.arrayContaining(['PENDING', 'PARTIAL']));
  expect((await settledHistory.json()).data.sales).toEqual([
    expect.objectContaining({
      id: settled.id,
      credit: expect.objectContaining({ status: 'SETTLED' }),
    }),
  ]);
  expect((await page.request.get(`${historyUrl}?type=OTRO`)).status()).toBe(400);

  const foreignBusinessId = randomUUID();
  const foreignCustomerId = randomUUID();
  await withDb(async (db) => {
    await db.query('INSERT INTO "Business"(id, name, "updatedAt") VALUES ($1, $2, now())', [
      foreignBusinessId,
      'Negocio HU-36 de otra prueba',
    ]);
    await db.query(
      'INSERT INTO "Customer"(id, name, "businessId", "updatedAt") VALUES ($1, $2, $3, now())',
      [foreignCustomerId, 'Cliente ajeno HU-36', foreignBusinessId],
    );
  });
  try {
    expect(
      (
        await page.request.get(`${BACKEND_URL}/api/customers/${foreignCustomerId}/history`)
      ).status(),
    ).toBe(404);
  } finally {
    await withDb(async (db) => {
      await db.query('DELETE FROM "Customer" WHERE id = $1', [foreignCustomerId]);
      await db.query('DELETE FROM "Business" WHERE id = $1', [foreignBusinessId]);
    });
  }
  expect(
    (await page.request.get(`${BACKEND_URL}/api/customers/${randomUUID()}/history`)).status(),
  ).toBe(404);

  await page.goto('/customers');
  await page.getByLabel('Buscar clientes').fill(name);
  await page.getByRole('button', { name: `Ver historial de ${name}` }).click();
  const dialog = page.getByRole('dialog', { name: `Historial de ${name}` });
  const table = dialog.getByRole('table', { name: 'Historial de compras del cliente' });
  await expect(table.locator('tbody tr')).toHaveCount(4);
  const pageTwoRequest = (url: URL): boolean =>
    url.pathname === `/api/customers/${customerId}/history` && url.searchParams.get('page') === '2';
  await page.route(pageTwoRequest, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 300));
    await route.continue();
  });
  await dialog.getByRole('button', { name: 'Siguiente', exact: true }).click();
  await expect(dialog.locator('.table-wrapper')).toHaveClass(/table-wrapper--busy/);
  await expect(table.locator('tbody tr')).toHaveCount(4);
  await expect(dialog.getByText('Mostrando 5–5 de 5 compras')).toBeVisible();
  await page.unroute(pageTwoRequest);
  await expect(table.locator('tbody tr')).toHaveCount(1);
  await dialog.getByRole('button', { name: 'Anterior', exact: true }).click();
  await expect(table.locator('tbody tr')).toHaveCount(4);

  await dialog.getByLabel('Filtrar compras del cliente').selectOption('CASH');
  await expect(table.locator('tbody tr')).toHaveCount(2);
  const cashRow = table.locator('tbody tr').filter({ hasText: `#${cash.number}` });
  await expect(cashRow).toContainText('Contado');
  // Al contado no hay nada pendiente.
  await expect(cashRow.locator('td').nth(5)).toHaveText('—');
  await cashRow
    .getByRole('button', { name: `Ver los 2 productos de la venta ${cash.number}`, exact: true })
    .click();
  const products = page.getByRole('dialog', { name: `Productos de la venta #${cash.number}` });
  await expect(products.getByRole('table', { name: 'Productos de la venta' })).toContainText(
    'Arroz 1 kg',
  );
  await products.getByRole('button', { name: 'Cerrar' }).click();

  await cashRow.getByRole('button', { name: `Ver detalle de la venta ${cash.number}` }).click();
  const detail = page.getByRole('dialog', { name: `Detalle de venta #${cash.number}` });
  await expect(detail.getByRole('table', { name: 'Detalle de productos vendidos' })).toContainText(
    'Café molido 500 g',
  );
  await detail.getByRole('button', { name: 'Cerrar' }).click();

  await dialog.getByLabel('Filtrar compras del cliente').selectOption('CREDIT_PENDING');
  await expect(table.locator('tbody tr')).toHaveCount(2);
  await expect(table).toContainText('Pendiente');
  await expect(table).toContainText('Pago parcial');
  // Cada dato en su columna: el estado de la venta y el del fiado apilados, y lo
  // que se debe con lo abonado debajo (₡2 000 fiados, ₡500 abonados).
  const partialCells = table
    .locator('tbody tr')
    .filter({ hasText: `#${partial.number}` })
    .locator('td');
  await expect(partialCells.nth(4).locator('.badge')).toHaveText(['Completada', 'Pago parcial']);
  await expect(partialCells.nth(5)).toHaveText(/^₡1\s500,00Abonado ₡500,00$/);
  await dialog.getByLabel('Filtrar compras del cliente').selectOption('CREDIT_SETTLED');
  await expect(table.locator('tbody tr')).toHaveCount(1);
  await expect(table).toContainText('Pagado');
});

test('avisa cuando el cliente no tiene compras registradas', async ({ page }) => {
  const name = 'Cliente sin compras HU-36';
  await createCustomer(page, name);
  await page.goto('/customers');
  await page.getByLabel('Buscar clientes').fill(name);
  await page.getByRole('button', { name: `Ver historial de ${name}` }).click();

  await expect(
    page
      .getByRole('dialog', { name: `Historial de ${name}` })
      .getByText('Este cliente no tiene compras registradas'),
  ).toBeVisible();
});

test('la caja permite asociar opcionalmente un cliente a una venta al contado', async ({
  page,
}) => {
  const name = 'Cliente contado HU-36';
  const customerId = await createCustomer(page, name);
  await page.goto('/sales');
  await page.getByLabel('Código de barras o código del producto').fill('P001');
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Cantidad de Café molido 500 g')).toHaveValue('1');
  await page.getByRole('radio', { name: 'Efectivo' }).check();
  await page.getByLabel('Monto recibido').fill('1000.00');
  await page.getByLabel('Cliente (opcional)').selectOption(customerId);
  const saleResponse = page.waitForResponse(
    (response) =>
      response.url() === `${BACKEND_URL}/api/sales` && response.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Finalizar venta' }).click();
  expect((await saleResponse).status()).toBe(201);

  const response = await page.request.get(
    `${BACKEND_URL}/api/customers/${customerId}/history?type=CASH`,
  );
  expect(response.status()).toBe(200);
  expect((await response.json()).data.sales).toEqual([
    expect.objectContaining({
      paymentMethod: 'CASH',
      customer: expect.objectContaining({ id: customerId, name }),
    }),
  ]);
});
