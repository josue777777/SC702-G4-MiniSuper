import type { ProductsRepository } from '../repositories/products.repository.js';
import { randomInt } from 'node:crypto';
import type {
  CreateProductPlan,
  InventoryMovementPlan,
  ProductDto,
  ProductFormOptionsDto,
  ProductImage,
  UpdateProductPlan,
} from '../types/products.js';
import { buildCatalogWorkbook } from '../utils/catalog-xlsx.js';
import { todayInBusinessZone } from '../utils/dates.js';
import { planPrincipalCost } from './principal-cost.js';
import { HttpError } from '../utils/http-error.js';
import type {
  CreateProductInput,
  ProductImageInput,
  ProductListQuery,
  UpdateProductInput,
} from '../validators/products.validator.js';
import { hasImageSignature } from '../utils/image.js';

/** Motivo del movimiento que deja el stock inicial de un producto (HU-01). */
export const INITIAL_STOCK_REASON = 'Stock inicial';

/** Motivo del movimiento que deja un ajuste manual de stock (HU-02). */
export const STOCK_ADJUSTMENT_REASON = 'Ajuste desde edición de producto';
const BARCODE_GENERATION_ATTEMPTS = 5;

/**
 * Genera un EAN-13 válido para uso interno (HU-07); no equivale a un código
 * comercial GS1.
 *
 * Cálculo del dígito de control: los 12 dígitos se multiplican alternando por 1 y
 * por 3, se suman, y el control es lo que falta para llegar a la siguiente decena.
 *
 * @param randomNumber Fuente de números al azar (en las pruebas se pasa una fija).
 * @returns 13 dígitos.
 * @example
 * generateInternalEan13(() => 750123456789); // "7501234567893" (suma 117 → control 3)
 */
export function generateInternalEan13(randomNumber: (max: number) => number = randomInt): string {
  const payload = String(randomNumber(1_000_000_000_000)).padStart(12, '0');
  const sum = [...payload].reduce(
    (total, digit, index) => total + Number(digit) * (index % 2 === 0 ? 1 : 3),
    0,
  );

  return `${payload}${(10 - (sum % 10)) % 10}`;
}

/**
 * Ajuste de stock que corresponde a una edición, o `null` si el stock no cambió.
 *
 * `quantity` es la diferencia en valor absoluto, porque en el esquema la
 * cantidad siempre es positiva y el sentido lo da `type` (`ADJUSTMENT` cubre
 * tanto un aumento como una disminución del stock).
 *
 * @param currentStock Stock guardado antes de la edición.
 * @param nextStock Stock que pide el formulario.
 * @example
 * buildStockAdjustment(20, 18);
 * // { type: 'ADJUSTMENT', quantity: 2, stockBefore: 20, stockAfter: 18, reason: … }
 * buildStockAdjustment(20, 20); // null: no se guarda movimiento
 */
export function buildStockAdjustment(
  currentStock: number,
  nextStock: number,
): InventoryMovementPlan | null {
  if (currentStock === nextStock) {
    return null;
  }

  return {
    type: 'ADJUSTMENT',
    quantity: Math.abs(nextStock - currentStock),
    stockBefore: currentStock,
    stockAfter: nextStock,
    reason: STOCK_ADJUSTMENT_REASON,
  };
}

/** Lanza `409` si el código ya lo usa otro producto (HU-01, HU-02). */
async function assertCodeIsAvailable(
  repository: ProductsRepository,
  code: string,
  exceptProductId?: string,
): Promise<void> {
  if (await repository.existsByCode(code, exceptProductId)) {
    throw HttpError.conflict('Ya existe un producto con ese código.');
  }
}

async function assertBarcodeIsAvailable(
  repository: ProductsRepository,
  barcode: string,
  exceptProductId?: string,
): Promise<void> {
  if (await repository.existsByBarcode(barcode, exceptProductId)) {
    throw HttpError.conflict('El código de barras ya está asociado a otro producto.');
  }
}

/** Lanza `400` si la categoría no existe o está inactiva (HU-01, HU-02). */
async function assertCategoryIsUsable(
  repository: ProductsRepository,
  categoryId: string,
): Promise<void> {
  if ((await repository.findActiveCategory(categoryId)) === null) {
    throw HttpError.badRequest('La categoría indicada no existe o está inactiva.');
  }
}

/** Lanza `400` si el proveedor no existe o está inactivo (HU-01, HU-02). */
async function assertSupplierIsUsable(
  repository: ProductsRepository,
  supplierId: string,
): Promise<void> {
  if ((await repository.findActiveSupplier(supplierId)) === null) {
    throw HttpError.badRequest('El proveedor indicado no existe o está inactivo.');
  }
}

/**
 * Reglas de negocio del catálogo de productos (HU-01, HU-02, HU-03).
 *
 * No conoce HTTP (nada de `req`/`res`) ni Prisma: recibe el repositorio por
 * constructor, decide qué debe pasar y delega la persistencia. Los errores
 * esperados se lanzan como `HttpError` y el middleware de errores los convierte
 * en la respuesta correspondiente.
 */
export class ProductsService {
  constructor(private readonly repository: ProductsRepository) {}

  /**
   * Lista para la pantalla de administración. Sin filtros incluye los productos
   * inactivos, que es lo que permite comprobar la desactivación de HU-03. Al
   * filtrar por categoría, buscar (HU-05) o ambas cosas a la vez, solo devuelve
   * los activos.
   */
  async listProducts(query: ProductListQuery = {}): Promise<ProductDto[]> {
    const { categoryId, q: search } = query;

    if (categoryId === undefined && search === undefined) {
      return this.repository.list();
    }

    return this.repository.list({ categoryId, search, activeOnly: true });
  }

  /**
   * Exporta a Excel el catálogo de productos ACTIVOS, completo (HU-33), o solo el
   * de una categoría. Sin productos no genera un archivo vacío: responde 404 con
   * un mensaje claro para el dueño.
   */
  async exportCatalog(categoryId?: string): Promise<{ fileName: string; content: Buffer }> {
    const products = await this.repository.list({ categoryId, activeOnly: true });

    if (products.length === 0) {
      throw HttpError.notFound(
        categoryId === undefined
          ? 'No hay productos activos para exportar.'
          : 'No hay productos activos en esa categoría para exportar.',
      );
    }

    return {
      fileName: `catalogo-productos-${todayInBusinessZone()}.xlsx`,
      content: await buildCatalogWorkbook(products),
    };
  }

  /**
   * Datos de apoyo de los formularios. Solo categorías y proveedores activos:
   * un formulario no debe ofrecer una opción que el backend va a rechazar.
   */
  async getFormOptions(): Promise<ProductFormOptionsDto> {
    const [categories, suppliers] = await Promise.all([
      this.repository.listActiveCategories(),
      this.repository.listActiveSuppliers(),
    ]);

    return { categories, suppliers };
  }

  /*
   * HU-07: genera y persiste un codigo con el formato EAN-13. Se impone en la base de
   * datos y la escritura condicional evita reemplazos sin confirmación.
   */
  async generateProductBarcode(id: string, replaceExisting: boolean): Promise<ProductDto> {
    const current = await this.requireProduct(id);

    if (current.barcode !== null && !replaceExisting) {
      throw HttpError.conflict('El producto ya tiene un código de barras.');
    }

    for (let attempt = 0; attempt < BARCODE_GENERATION_ATTEMPTS; attempt += 1) {
      const updated = await this.repository.assignBarcode(
        id,
        generateInternalEan13(),
        replaceExisting,
      );

      if (updated !== null) {
        return updated;
      }

      const latest = await this.requireProduct(id);

      if (latest.barcode !== null && !replaceExisting) {
        throw HttpError.conflict('El producto ya tiene un código de barras.');
      }
    }

    throw HttpError.conflict('No se pudo generar un código único. Intente de nuevo.');
  }

  /**
   * HU-01 — registrar producto.
   *
   * Valida que el código no esté repetido y que la categoría y el proveedor sean
   * utilizables, y encarga al repositorio la creación del producto, la relación
   * con el proveedor principal y el movimiento de entrada del stock inicial,
   * todo en una transacción.
   */
  async createProduct(input: CreateProductInput): Promise<ProductDto> {
    await assertCodeIsAvailable(this.repository, input.code);
    if (input.barcode !== undefined) {
      await assertBarcodeIsAvailable(this.repository, input.barcode);
    }
    await assertCategoryIsUsable(this.repository, input.categoryId);
    await assertSupplierIsUsable(this.repository, input.supplierId);

    const plan: CreateProductPlan = {
      fields: input,
      initialMovement:
        input.stock > 0
          ? {
              type: 'ENTRY',
              quantity: input.stock,
              stockBefore: 0,
              stockAfter: input.stock,
              reason: INITIAL_STOCK_REASON,
            }
          : null,
    };

    return this.repository.createProduct(plan);
  }

  /**
   * HU-02 — editar producto.
   *
   * Además de validar los datos, deja constancia del cambio de stock: si el
   * dueño modifica la cantidad a mano se registra un `ADJUSTMENT` con el antes y
   * el después, en lugar de mover `Product.stock` en silencio (HU-10).
   *
   * No toca las ventas ya registradas: `SaleItem` guarda su propio precio y
   * costo, así que cambiar el precio del producto no reescribe el historial.
   *
   * Tampoco pisa lo que cobra un proveedor: `planPrincipalCost` decide qué
   * precio de compra se guarda (HU-39). Al cambiar de principal sin tocar el
   * precio, el producto pasa a costar lo que cobra el nuevo principal.
   */
  async updateProduct(id: string, input: UpdateProductInput): Promise<ProductDto> {
    const current = await this.repository.findById(id);

    if (current === null) {
      throw HttpError.notFound('El producto no existe.');
    }

    if (input.code !== current.code) {
      await assertCodeIsAvailable(this.repository, input.code, id);
    }

    if (input.barcode !== undefined && input.barcode !== current.barcode) {
      if (current.barcode !== null) {
        throw HttpError.conflict(
          'El producto ya tiene un código de barras. Use la acción de reemplazo para cambiarlo.',
        );
      }

      await assertBarcodeIsAvailable(this.repository, input.barcode, id);
    }

    await assertCategoryIsUsable(this.repository, input.categoryId);
    await assertSupplierIsUsable(this.repository, input.supplierId);

    const plan: UpdateProductPlan = {
      fields: input,
      stockMovement: buildStockAdjustment(current.stock, input.stock),
      principalCost: planPrincipalCost(
        { cost: current.cost, supplierId: current.preferredSupplierId },
        { cost: input.cost, supplierId: input.supplierId },
        await this.repository.findSupplierCost(id, input.supplierId),
      ),
    };

    return this.repository.updateProduct(id, plan);
  }

  /**
   * HU-03 — desactivar producto (baja lógica).
   *
   * Nunca borra: solo pone `isActive = false`, de modo que el producto deja de
   * ofrecerse en ventas pero las ventas y los movimientos que lo referencian
   * siguen existiendo. Es idempotente: si ya estaba inactivo se devuelve tal
   * cual, sin escribir otra vez.
   */
  async deactivateProduct(id: string): Promise<ProductDto> {
    const current = await this.repository.findById(id);

    if (current === null) {
      throw HttpError.notFound('El producto no existe.');
    }

    if (!current.isActive) {
      return current;
    }

    return this.repository.deactivate(id);
  }

  /**
   * HU-03 — volver a activar un producto desactivado: reaparece en ventas y en
   * las búsquedas. Idempotente, igual que desactivar: si ya estaba activo se
   * devuelve tal cual.
   */
  async activateProduct(id: string): Promise<ProductDto> {
    const current = await this.requireProduct(id);

    return current.isActive ? current : this.repository.activate(id);
  }

  /**
   * HU-03 — borrar un producto para siempre. Más adelante solo podrá hacerlo
   * el administrador (cuando existan los roles de HU-11 … HU-15).
   *
   * Reglas, para no perder historial (criterio de HU-03):
   * - Solo se borra un producto ya desactivado: son dos pasos a propósito.
   * - Si aparece en ventas o pedidos, no se borra: esos documentos son el
   *   historial del negocio. Se queda desactivado.
   * - Si no, se borra con sus movimientos de stock (p. ej. uno creado por error).
   */
  async deleteProduct(id: string): Promise<void> {
    const current = await this.requireProduct(id);

    if (current.isActive) {
      throw HttpError.conflict('Primero desactive el producto; solo se borra uno desactivado.');
    }

    const references = await this.repository.countReferences(id);

    if (references.sales > 0 || references.purchaseOrders > 0) {
      throw HttpError.conflict(
        `No se puede borrar: aparece en ${references.sales} venta(s) y ` +
          `${references.purchaseOrders} pedido(s). Se queda desactivado para conservar el historial.`,
        references,
      );
    }

    await this.repository.deletePermanently(id);
  }

  /**
   * HU-01 — imagen opcional del producto. Reemplaza la anterior si había una.
   * Rechaza el archivo si su contenido no coincide con el tipo declarado.
   */
  async setProductImage(id: string, image: ProductImageInput): Promise<ProductDto> {
    await this.requireProduct(id);

    if (!hasImageSignature(image.mimeType, image.data)) {
      throw HttpError.badRequest('El archivo no es una imagen PNG, JPG o WEBP válida.');
    }

    return this.repository.saveImage(id, image);
  }

  /** HU-01 — imagen guardada del producto, para mostrarla en su ficha. */
  async getProductImage(id: string): Promise<ProductImage> {
    const image = await this.repository.findImage(id);

    if (image === null) {
      throw HttpError.notFound('El producto no tiene imagen.');
    }

    return image;
  }

  /** HU-01 — quitar la imagen. Si no tenía, no escribe nada. */
  async removeProductImage(id: string): Promise<ProductDto> {
    const current = await this.requireProduct(id);

    return current.imageUrl === null ? current : this.repository.removeImage(id);
  }

  private async requireProduct(id: string): Promise<ProductDto> {
    const current = await this.repository.findById(id);

    if (current === null) {
      throw HttpError.notFound('El producto no existe.');
    }

    return current;
  }
}
