/** Contratos de ventas, clientes e historial (HU-16 a HU-18, HU-36). Reflejan backend/src/types/sales.ts. */

export type PaymentMethod = 'CASH' | 'CARD' | 'CREDIT';
export type SaleStatus = 'COMPLETED' | 'PARTIALLY_RETURNED' | 'RETURNED' | 'VOID';
export type SaleAdjustmentType = 'RETURN' | 'VOID';

export interface SaleProduct {
  id: string;
  code: string;
  barcode: string | null;
  name: string;
  price: string;
  stock: number;
  isActive: boolean;
}

export interface SaleLine {
  id: string;
  productId: string;
  code: string;
  name: string;
  quantity: number;
  returnedQuantity: number;
  availableQuantity: number;
  unitPrice: string;
  subtotal: string;
}

export interface SaleAdjustment {
  id: string;
  type: SaleAdjustmentType;
  reason: string;
  total: string;
  createdAt: string;
  items: { saleItemId: string; productName: string; quantity: number }[];
}

export interface Sale {
  id: string;
  number: number;
  createdAt: string;
  paymentMethod: PaymentMethod;
  status: SaleStatus;
  total: string;
  originalTotal: string;
  cashReceived: string | null;
  customer: { id: string; name: string } | null;
  items: SaleLine[];
  adjustments: SaleAdjustment[];
  change: string | null;
  customerBalance: string | null;
}

export interface SaleSummary {
  id: string;
  number: number;
  createdAt: string;
  paymentMethod: PaymentMethod;
  status: SaleStatus;
  total: string;
  customerName: string | null;
  itemCount: number;
}

export interface DailySalesHistory {
  date: string;
  page: number;
  pageSize: number;
  matchingCount: number;
  sales: Omit<Sale, 'change' | 'customerBalance'>[];
  day: { saleCount: number; originalTotal: string; total: string };
}

export type SaleAdjustmentPayload =
  | {
      type: 'RETURN';
      reason: string;
      items: { saleItemId: string; quantity: number }[];
    }
  | { type: 'VOID'; reason: string };

/** Totales agregados de las ventas del día de negocio (HU-37). */
export interface DailySalesSummary {
  saleCount: number;
  total: string;
  cash: string;
  card: string;
  credit: string;
}

/** El navegador solo envía producto y cantidad: precios y total los calcula el servidor. */
export interface CreateSalePayload {
  idempotencyKey: string;
  items: { productId: string; quantity: number }[];
  paymentMethod: PaymentMethod;
  cashReceived?: string;
  /** Cliente opcional para contado; obligatorio si `paymentMethod` es `CREDIT`. */
  customerId?: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string | null;
  /** Ventas a crédito acumuladas menos abonos. */
  balance: string;
}

export type CustomerHistoryType = 'CASH' | 'CREDIT_PENDING' | 'CREDIT_SETTLED';
export type CustomerCreditStatus = 'PENDING' | 'PARTIAL' | 'SETTLED';

export interface CustomerHistorySale extends Omit<Sale, 'change' | 'customerBalance'> {
  /** Importe abonado y saldo pendiente de la venta a crédito; null si fue contado. */
  credit: {
    paidAmount: string;
    pendingAmount: string;
    status: CustomerCreditStatus;
  } | null;
}

export interface CustomerHistoryPage {
  sales: CustomerHistorySale[];
  page: number;
  pageSize: number;
  matchingCount: number;
}

export interface CustomerPayload {
  name: string;
  phone: string;
}
