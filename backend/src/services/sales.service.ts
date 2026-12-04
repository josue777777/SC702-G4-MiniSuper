/** Reglas de caja, pagos y consultas del historial de ventas y clientes. */
import type { CustomersRepository } from '../repositories/customers.repository.js';
import type { SalesRepository } from '../repositories/sales.repository.js';
import type {
  CreateSalePlan,
  CustomerHistoryDto,
  CustomerHistoryFilter,
  DailySalesSummaryDto,
  DailySalesHistoryDto,
  DailySalesHistoryFilter,
  SaleAdjustmentPlan,
  SaleDto,
  SaleListFilter,
  SaleProductDto,
  SaleRecord,
  SaleSummaryDto,
} from '../types/sales.js';
import { HttpError } from '../utils/http-error.js';
import { formatCents, formatColones, toCents } from '../utils/money.js';
import { todayInBusinessZone } from '../utils/dates.js';
import type { CreateSaleInput } from '../validators/sales.validator.js';
import { creditBalance } from './customers.service.js';

export interface CreatedSale {
  sale: SaleDto;
  /** `false` si era un reintento de una venta ya registrada (misma llave). */
  created: boolean;
}

/** Resultados de la búsqueda manual de la caja: pocos y precisos, no un catálogo. */
const PRODUCT_SEARCH_LIMIT = 10;

/** Reglas de negocio de ventas, fiados e historial por cliente (HU-16 a HU-20, HU-36). */
export class SalesService {
  constructor(
    private readonly repository: SalesRepository,
    private readonly customers: CustomersRepository,
  ) {}

  /** Producto vendible a partir del código leído o escrito (HU-16). */
  async lookupProduct(code: string): Promise<SaleProductDto> {
    const product = await this.repository.findProductByCode(code);

    if (product === null) {
      throw HttpError.notFound(
        `No se encontró un producto con el código "${code}". Regístrelo en el catálogo de inventario.`,
      );
    }

    if (!product.isActive) {
      throw HttpError.conflict(`El producto "${product.name}" está desactivado y no se vende.`);
    }

    return product;
  }

  /**
   * Búsqueda manual cuando el lector no reconoce el código (HU-16): solo
   * productos activos (los desactivados no se venden), como mucho 10, por
   * nombre. El precio y el stock son los del catálogo; al vender se vuelven a
   * validar en `createSale`.
   */
  searchProducts(term: string): Promise<SaleProductDto[]> {
    return this.repository.searchSellableProducts(term, PRODUCT_SEARCH_LIMIT);
  }

  /**
   * Confirma una venta. El precio y el total se calculan AQUÍ con los precios
   * vigentes del catálogo: lo que envíe el navegador no puede cambiarlos.
   */
  async createSale(input: CreateSaleInput): Promise<CreatedSale> {
    // Un mismo producto repetido se suma en una sola línea.
    const quantities = new Map<string, number>();

    for (const line of input.items) {
      quantities.set(line.productId, (quantities.get(line.productId) ?? 0) + line.quantity);
    }

    const products = await this.repository.findProductsByIds([...quantities.keys()]);
    const byId = new Map(products.map((product) => [product.id, product]));
    const items: CreateSalePlan['items'] = [];
    let totalCents = 0n;

    for (const [productId, quantity] of quantities) {
      const product = byId.get(productId);

      if (product === undefined) {
        throw HttpError.notFound('Uno de los productos de la venta ya no existe.');
      }

      if (!product.isActive) {
        throw HttpError.conflict(`El producto "${product.name}" está desactivado y no se vende.`);
      }

      if (quantity > product.stock) {
        throw HttpError.conflict(
          `Stock insuficiente de "${product.name}": disponible ${product.stock}, pedido ${quantity}.`,
        );
      }

      items.push({ productId, quantity, expectedUnitPrice: product.price });
      totalCents += toCents(product.price) * BigInt(quantity);
    }

    const total = formatCents(totalCents);
    const { customerId, cashReceived } = await this.validatePayment(input, totalCents);

    const outcome = await this.repository.createSale({
      idempotencyKey: input.idempotencyKey,
      paymentMethod: input.paymentMethod,
      customerId,
      cashReceived,
      total,
      items,
    });

    if (!outcome.ok) {
      const name = byId.get(outcome.productId)?.name ?? 'un producto';

      if (outcome.reason === 'PRICE_CHANGED') {
        throw HttpError.conflict(`El precio de "${name}" cambió. Vuelva a agregar el producto.`);
      }

      throw HttpError.conflict(
        outcome.reason === 'UNAVAILABLE'
          ? `El producto "${name}" ya no está disponible para la venta.`
          : `Stock insuficiente de "${name}": otra venta se llevó las unidades.`,
      );
    }

    return { sale: await this.withDerived(outcome.sale), created: outcome.created };
  }

  async getSale(id: string): Promise<SaleDto> {
    const sale = await this.repository.findById(id);

    if (sale === null) {
      throw HttpError.notFound('La venta no existe.');
    }

    return this.withDerived(sale);
  }

  /** Comprueba que el cliente sea del negocio y devuelve una página de sus compras. */
  async getCustomerHistory(
    customerId: string,
    filter: CustomerHistoryFilter,
  ): Promise<CustomerHistoryDto> {
    const customer = await this.customers.findRef(customerId);

    if (customer === null) {
      throw HttpError.notFound('El cliente no existe.');
    }

    const result = await this.repository.customerHistory(customerId, filter);

    return { ...result, page: filter.page, pageSize: filter.pageSize };
  }

  /** Historial mínimo, con filtro por método de pago (HU-17). El módulo completo es HU-20. */
  async listSales(filter: SaleListFilter): Promise<SaleSummaryDto[]> {
    return this.repository.list(filter);
  }

  async getDailyHistory(
    filter: DailySalesHistoryFilter,
    now: Date = new Date(),
  ): Promise<DailySalesHistoryDto> {
    const date = filter.date ?? todayInBusinessZone(now);
    // Costa Rica permanece en UTC-6 durante todo el año.
    const startAt = new Date(`${date}T06:00:00.000Z`);
    const endAt = new Date(startAt.getTime() + 86_400_000);
    const result = await this.repository.dailyHistory(startAt, endAt, filter);

    return { date, page: filter.page, pageSize: filter.pageSize, ...result };
  }

  async adjustSale(saleId: string, input: Omit<SaleAdjustmentPlan, 'saleId'>): Promise<SaleDto> {
    const outcome = await this.repository.adjustSale({ ...input, saleId });

    if (!outcome.ok) {
      if (outcome.reason === 'PAID_EXCEEDS') {
        const action = input.type === 'VOID' ? 'anular la venta' : 'registrar esta devolución';
        const detail =
          outcome.scope === 'SALE'
            ? `la venta #${outcome.number} ya tiene ${formatColones(toCents(outcome.paid))} abonados y su importe quedaría en ${formatColones(toCents(outcome.remaining))}`
            : `el cliente ya abonó ${formatColones(toCents(outcome.paid))} y solo le quedarían ${formatColones(toCents(outcome.remaining))} fiados`;

        throw HttpError.conflict(
          `No se puede ${action}: ${detail}. El sistema no devuelve dinero ni maneja saldos a favor, así que no se registró ningún cambio.`,
          { reason: 'PAID_EXCEEDS', paid: outcome.paid, remaining: outcome.remaining },
        );
      }

      switch (outcome.reason) {
        case 'NOT_FOUND':
          throw HttpError.notFound('La venta no existe.');
        case 'ALREADY_VOID':
          throw HttpError.conflict('La venta ya fue anulada y no admite más ajustes.');
        case 'ALREADY_RETURNED':
          throw HttpError.conflict('Todos los productos de la venta ya fueron devueltos.');
        case 'INVALID_ITEM':
          throw HttpError.badRequest('Uno de los productos no pertenece a esta venta.');
        case 'QUANTITY_EXCEEDED':
          throw HttpError.conflict('La cantidad solicitada supera los productos aún disponibles.');
      }
    }

    return this.withDerived(outcome.sale);
  }

  /** Totales del día calendario del negocio (Costa Rica), sin truncar el historial. */
  async getDailySummary(now: Date = new Date()): Promise<DailySalesSummaryDto> {
    const day = todayInBusinessZone(now);
    // Costa Rica is UTC-6 year-round, so business midnight is 06:00 UTC.
    const startAt = new Date(`${day}T06:00:00.000Z`);
    const endAt = new Date(startAt.getTime() + 24 * 60 * 60 * 1000);

    return this.repository.dailySummary(startAt, endAt);
  }

  /** Reglas del método de pago: efectivo con monto suficiente, tarjeta sin monto, fiado con cliente. */
  private async validatePayment(
    input: CreateSaleInput,
    totalCents: bigint,
  ): Promise<{ customerId: string | null; cashReceived: string | null }> {
    let cashReceived: string | null = null;

    if (input.paymentMethod === 'CASH') {
      if (input.cashReceived === undefined) {
        throw HttpError.badRequest('Indique el monto recibido en efectivo.', {
          cashReceived: ['Indique el monto recibido en efectivo.'],
        });
      }

      if (toCents(input.cashReceived) < totalCents) {
        throw HttpError.badRequest('El monto recibido es menor al total de la venta.', {
          cashReceived: ['El monto recibido es menor al total de la venta.'],
        });
      }

      cashReceived = formatCents(toCents(input.cashReceived));
    } else if (input.cashReceived !== undefined) {
      throw HttpError.badRequest('El monto recibido solo aplica a pagos en efectivo.');
    }

    if (input.paymentMethod === 'CREDIT' && input.customerId === undefined) {
      throw HttpError.badRequest('Una venta a crédito necesita un cliente.', {
        customerId: ['Seleccione o cree el cliente al que se le fía.'],
      });
    }

    if (input.customerId === undefined) {
      return { customerId: null, cashReceived };
    }

    const customer = await this.customers.findRef(input.customerId);

    if (customer === null) {
      throw HttpError.notFound('El cliente indicado no existe.');
    }

    if (!customer.isActive) {
      throw HttpError.conflict(`El cliente "${customer.name}" está inactivo.`);
    }

    return { customerId: customer.id, cashReceived };
  }

  /** Cambio y saldo del fiado: se derivan, no se guardan. */
  private async withDerived(sale: SaleRecord): Promise<SaleDto> {
    const change =
      sale.paymentMethod === 'CASH' && sale.cashReceived !== null
        ? formatCents(toCents(sale.cashReceived) - toCents(sale.originalTotal))
        : null;
    const customerBalance =
      sale.paymentMethod === 'CREDIT' && sale.customer !== null
        ? creditBalance(await this.customers.getCreditTotals(sale.customer.id))
        : null;

    return { ...sale, change, customerBalance };
  }
}
