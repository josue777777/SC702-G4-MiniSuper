import { expect, test, type Locator, type Page } from '@playwright/test';
import { withDb } from '../support/db';
import { saveEvidence } from '../support/evidence';
import { resetCatalog, seedProducts, signInAsOwner, type SeedProduct } from '../support/fixtures';

/**
 * HU-23 — Sugerencia automática de pedido. En Pedidos, «✨ Sugerir pedido» abre
 * una ventana con los productos en su mínimo o por debajo (la regla de HU-08),
 * agrupados por proveedor, con la cantidad sugerida, el costo, el subtotal y el
 * total estimado. El dueño ajusta las cantidades y «Crear pedido» abre el
 * formulario de pedido ya lleno para confirmarlo.
 */

/** Producto de prueba con los datos que no cambian entre productos. */
function product(
  code: string,
  name: string,
  fields: Pick<SeedProduct, 'stock' | 'cost' | 'supplier'> & {
    minStock?: number;
    maxStock?: number;
  },
): SeedProduct {
  return { code, name, category: 'Abarrotes', price: '2000.00', ...fields };
}

const CENTRAL = 'Distribuidora Central';

/**
 * Cinco productos de Distribuidora Central en su mínimo o por debajo (uno
 * exactamente en el mínimo), uno de Lácteos del Valle, uno sin proveedor, uno
 * por encima del mínimo y uno sin mínimo definido.
 *
 * Cantidad sugerida: hasta el máximo; sin máximo, hasta pasar el mínimo.
 *   Arroz    2 → máx 20       = 18 × ₡600   = ₡10 800
 *   Azúcar   0 → mín 5 + 1    =  6 × ₡900   = ₡5 400  (Agotado)
 *   Café     5 → mín 5 + 1    =  1 × ₡1 800 = ₡1 800  (en el mínimo)
 *   Frijoles 3 → máx 12       =  9 × ₡1 000 = ₡9 000
 *   Harina   1 → máx 10       =  9 × ₡500   = ₡4 500
 *   Total estimado Distribuidora Central    = ₡31 500
 */
const LOW_STOCK_CATALOG: SeedProduct[] = [
  product('P-01', 'Arroz 1 kg', {
    stock: 2,
    minStock: 10,
    maxStock: 20,
    cost: '600.00',
    supplier: CENTRAL,
  }),
  product('P-02', 'Azúcar 1 kg', { stock: 0, minStock: 5, cost: '900.00', supplier: CENTRAL }),
  product('P-03', 'Café 500 g', { stock: 5, minStock: 5, cost: '1800.00', supplier: CENTRAL }),
  product('P-04', 'Frijoles 1 kg', {
    stock: 3,
    minStock: 8,
    maxStock: 12,
    cost: '1000.00',
    supplier: CENTRAL,
  }),
  product('P-05', 'Harina 1 kg', {
    stock: 1,
    minStock: 4,
    maxStock: 10,
    cost: '500.00',
    supplier: CENTRAL,
  }),
  product('P-06', 'Leche 1 L', {
    stock: 1,
    minStock: 6,
    maxStock: 12,
    cost: '700.00',
    supplier: 'Lácteos del Valle',
  }),
  product('P-07', 'Sal 1 kg', { stock: 0, minStock: 3, cost: '300.00', supplier: null }),
  product('P-08', 'Aceite 1 L', { stock: 20, minStock: 5, cost: '1500.00', supplier: CENTRAL }),
  product('P-09', 'Vinagre 500 ml', { stock: 0, minStock: 0, cost: '400.00', supplier: CENTRAL }),
];

/** Abre la ventana de sugerencia desde Pedidos. */
async function openSuggestion(page: Page): Promise<Locator> {
  await page.goto('/orders');
  await page.getByRole('button', { name: '✨ Sugerir pedido' }).click();

  return page.getByRole('dialog', { name: 'Sugerencia de pedido' });
}

function suggestedRows(dialog: Locator): Locator {
  return dialog.getByRole('table', { name: 'Productos sugeridos' }).locator('tbody tr');
}

/** Pedidos guardados en la base, con sus líneas. */
async function savedOrderItems(): Promise<{ code: string; quantity: number }[]> {
  return withDb(async (client) => {
    const result = await client.query<{ code: string; quantity: number }>(
      `SELECT p.code, i.quantity FROM "PurchaseOrderItem" i JOIN "Product" p ON p.id = i."productId" ORDER BY p.code`,
    );

    return result.rows;
  });
}

async function orderCount(): Promise<number> {
  return withDb(async (client) => {
    const result = await client.query<{ count: string }>(`SELECT count(*) FROM "PurchaseOrder"`);

    return Number(result.rows[0]?.count ?? 0);
  });
}

test.beforeEach(async ({ page }) => {
  await signInAsOwner(page);
  await resetCatalog();
});

test.describe('con productos en su mínimo', () => {
  test.beforeEach(async () => {
    await seedProducts(LOW_STOCK_CATALOG);
  });

  test('identifica los productos en su mínimo o por debajo y los agrupa por proveedor', async ({
    page,
  }) => {
    const dialog = await openSuggestion(page);
    const supplier = dialog.getByLabel('Proveedor');
    const rows = suggestedRows(dialog);

    // Un grupo por proveedor, «Sin proveedor» al final; el primero ya elegido.
    await expect(supplier.locator('option')).toHaveText([
      `${CENTRAL} (5)`,
      'Lácteos del Valle (1)',
      'Sin proveedor (1)',
    ]);
    await expect(supplier).toHaveValue(/.+/);

    // De 4 en 4, por nombre; el que está justo en el mínimo también aparece.
    await expect(rows).toHaveCount(4);
    await expect(rows.nth(0)).toContainText('Arroz 1 kg');
    await expect(rows.nth(0)).toContainText('2 / 10');
    await expect(rows.nth(0)).toContainText('Bajo');
    await expect(rows.nth(0)).toContainText(/₡600,00/);
    await expect(rows.nth(0)).toContainText(/₡10\s800,00/);
    await expect(dialog.getByLabel('Cantidad de Arroz 1 kg')).toHaveValue('18');
    await expect(rows.nth(1)).toContainText('Agotado');
    await expect(dialog.getByLabel('Cantidad de Café 500 g')).toHaveValue('1');
    await expect(dialog).toContainText(/Total estimado \(5 producto\(s\)\)\s*₡31\s500,00/);
    await saveEvidence(page, 'HU-23', 'sugerencia-por-proveedor.png');

    // Cómo funciona va en el «?» de la ventana (PANTALLAS.md, regla 8), no abierto.
    await dialog.getByRole('button', { name: '¿Cómo funciona la sugerencia?' }).click();
    await expect(
      dialog.getByRole('dialog', { name: '¿Cómo funciona la sugerencia?' }),
    ).toContainText('«Crear pedido» no guarda nada');
    await dialog.getByRole('button', { name: 'Cerrar ayuda' }).click();

    await dialog
      .getByRole('navigation', { name: 'Páginas de productos' })
      .getByRole('button', { name: '2' })
      .click();
    await expect(rows).toHaveCount(1);
    await expect(rows.nth(0)).toContainText('Harina 1 kg');

    // Ni el que está por encima del mínimo ni el que no tiene mínimo.
    await supplier.selectOption({ label: 'Lácteos del Valle (1)' });
    await expect(rows).toHaveCount(1);
    await expect(rows.nth(0)).toContainText('Leche 1 L');
    await expect(dialog).not.toContainText('Aceite 1 L');
    await expect(dialog).not.toContainText('Vinagre 500 ml');
  });

  test('ajusta la cantidad, la conserva entre páginas y crea el pedido precargado', async ({
    page,
  }) => {
    const dialog = await openSuggestion(page);
    const pages = dialog.getByRole('navigation', { name: 'Páginas de productos' });

    await dialog.getByLabel('Cantidad de Arroz 1 kg').fill('10');
    // 31 500 − 8 × 600 = 26 700
    await expect(dialog).toContainText(/Total estimado \(5 producto\(s\)\)\s*₡26\s700,00/);

    await pages.getByRole('button', { name: '2' }).click();
    await pages.getByRole('button', { name: '1' }).click();
    await expect(dialog.getByLabel('Cantidad de Arroz 1 kg')).toHaveValue('10');

    await dialog.getByRole('button', { name: `Crear pedido a ${CENTRAL}` }).click();

    const form = page.getByRole('dialog', { name: 'Nuevo pedido' });
    await expect(form.getByLabel('Proveedor *')).toHaveValue(/.+/);
    await expect(form.getByLabel('Proveedor *').locator('option:checked')).toHaveText(CENTRAL);
    // Lo que trae la sugerencia va primero, para revisarlo sin buscarlo entre todo
    // el catálogo del proveedor: «Aceite 1 L» va antes por nombre, pero no se pidió.
    const formRows = form
      .getByRole('table', { name: 'Productos del proveedor' })
      .locator('tbody tr');
    await expect(formRows.nth(0)).toContainText('Arroz 1 kg');
    await expect(formRows.nth(3)).toContainText('Frijoles 1 kg');
    await expect(form).not.toContainText('Aceite 1 L');
    await expect(form.getByLabel('Cantidad de Arroz 1 kg')).toHaveValue('10');
    await expect(form).toContainText('Total (5 producto(s))');
    await saveEvidence(page, 'HU-23', 'pedido-precargado.png');

    await form.getByRole('button', { name: 'Generar pedido' }).click();
    await expect(form).toHaveCount(0);
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('dialog', { name: /PED-/ })).toBeVisible();

    expect(await savedOrderItems()).toEqual([
      { code: 'P-01', quantity: 10 },
      { code: 'P-02', quantity: 6 },
      { code: 'P-03', quantity: 1 },
      { code: 'P-04', quantity: 9 },
      { code: 'P-05', quantity: 9 },
    ]);
  });

  test('el buscador filtra mientras se escribe y el total sigue siendo el de todo el proveedor', async ({
    page,
  }) => {
    const dialog = await openSuggestion(page);
    const search = dialog.getByLabel('Buscar producto sugerido');
    const rows = suggestedRows(dialog);

    // Por nombre (sin tildes) o por código, sin botón «Buscar».
    await search.fill('harina');
    await expect(rows).toHaveCount(1);
    await expect(rows.nth(0)).toContainText('Harina 1 kg');
    await search.fill('P-02');
    await expect(rows).toHaveCount(1);
    await expect(rows.nth(0)).toContainText('Azúcar 1 kg');

    // Lo que se escribe con la búsqueda puesta cuenta en el pedido completo.
    await dialog.getByLabel('Cantidad de Azúcar 1 kg').fill('10');
    // 31 500 + 4 × 900 = 35 100, con los 5 productos aunque se vea uno.
    await expect(dialog).toContainText(/Total estimado \(5 producto\(s\)\)\s*₡35\s100,00/);

    await search.fill('yuca');
    await expect(dialog).toContainText(
      `Ningún producto sugerido de ${CENTRAL} coincide con «yuca».`,
    );

    await dialog.getByRole('button', { name: 'Limpiar' }).click();
    await expect(rows).toHaveCount(4);
    await expect(dialog.getByLabel('Cantidad de Azúcar 1 kg')).toHaveValue('10');

    // Otro proveedor empieza sin búsqueda.
    await search.fill('arroz');
    await dialog.getByLabel('Proveedor').selectOption({ label: 'Lácteos del Valle (1)' });
    await expect(search).toHaveValue('');
    await expect(rows.nth(0)).toContainText('Leche 1 L');
  });

  test('una cantidad en 0 se avisa y no deja crear el pedido; vacía, sale del total', async ({
    page,
  }) => {
    const dialog = await openSuggestion(page);
    const create = dialog.getByRole('button', { name: `Crear pedido a ${CENTRAL}` });

    await dialog.getByLabel('Cantidad de Arroz 1 kg').fill('0');
    await expect(dialog).toContainText('Las cantidades deben ser números enteros');
    await expect(create).toBeDisabled();

    await dialog.getByLabel('Cantidad de Arroz 1 kg').fill('');
    // 31 500 − 10 800 = 20 700, con un producto menos.
    await expect(dialog).toContainText(/Total estimado \(4 producto\(s\)\)\s*₡20\s700,00/);
    await expect(create).toBeEnabled();
  });

  test('«Cancelar» vuelve a donde se estaba y no guarda nada', async ({ page }) => {
    const dialog = await openSuggestion(page);

    await dialog.getByLabel('Cantidad de Arroz 1 kg').fill('7');
    await dialog.getByRole('button', { name: `Crear pedido a ${CENTRAL}` }).click();

    // Cancelar el formulario vuelve a la sugerencia, con lo escrito.
    const form = page.getByRole('dialog', { name: 'Nuevo pedido' });
    await form.getByRole('button', { name: 'Cancelar' }).click();
    await expect(form).toHaveCount(0);
    await expect(dialog.getByLabel('Cantidad de Arroz 1 kg')).toHaveValue('7');

    // Cancelar la sugerencia vuelve a Pedidos.
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('button', { name: '✨ Sugerir pedido' })).toBeVisible();
    expect(await orderCount()).toBe(0);
  });

  test('«Sin proveedor» no se puede pedir y lleva a Inventario', async ({ page }) => {
    const dialog = await openSuggestion(page);

    await dialog.getByLabel('Proveedor').selectOption({ label: 'Sin proveedor (1)' });
    await expect(suggestedRows(dialog)).toHaveCount(1);
    await expect(suggestedRows(dialog).nth(0)).toContainText('Sal 1 kg');
    await expect(dialog.getByLabel('Cantidad de Sal 1 kg')).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: /Crear pedido/ })).toHaveCount(0);
    // Dice las dos causas posibles y qué hacer, sin afirmar que no hay proveedores activos.
    await expect(dialog).toContainText(
      'No hay un proveedor a quien pedirlos: no tienen proveedor activo, o tienen varios y ninguno es el principal. Elija su proveedor principal en Inventario.',
    );

    await dialog.getByRole('link', { name: 'Ir a Inventario' }).click();
    await expect(page).toHaveURL(/\/inventory/);
  });
});

test('sin productos en su mínimo informa que no hay sugerencias pendientes', async ({ page }) => {
  await seedProducts([
    product('P-01', 'Arroz 1 kg', { stock: 30, minStock: 10, cost: '600.00', supplier: CENTRAL }),
  ]);

  const dialog = await openSuggestion(page);

  await expect(dialog).toContainText(
    'No hay sugerencias pendientes: ningún producto está por debajo del mínimo',
  );
  await expect(dialog.getByRole('table')).toHaveCount(0);
  await saveEvidence(page, 'HU-23', 'sin-sugerencias.png');
});
