/**
 * Contratos del módulo de pedidos a proveedor en el frontend (HU-22, HU-24), de la
 * sugerencia de pedido (HU-23) y de sus entregas con factura (HU-38).
 * Copia de `backend/src/types/purchase-orders.ts`; el dinero viaja como cadena
 * (`"1500.00"`).
 */

/** `PARTIAL`: llegó una parte y sigue abierto; `RECEIVED`: llegó todo o se concluyó. */
export type PurchaseOrderStatus = 'PENDING' | 'PARTIAL' | 'RECEIVED';

export interface PurchaseOrderItem {
  productId: string;
  productCode: string;
  productName: string;
  quantity: number;
  unitCost: string;
  /** `quantity * unitCost`. */
  subtotal: string;
  /** Suma de lo recibido en todas las entregas (HU-38). */
  receivedQuantity: number;
  /** Lo que falta por llegar. */
  pendingQuantity: number;
  /** ¿Vence? Si es `true`, al recibirlo se pide lote y fecha de vencimiento (HU-38). */
  perishable: boolean;
}

/** Un lote de lo que llegó (HU-38). `expirationDate`: `YYYY-MM-DD` o `null` si no vence. */
export interface ReceiptLot {
  lotNumber: string;
  expirationDate: string | null;
  quantity: number;
}

/** Una entrega del proveedor con su factura (HU-38). */
export interface PurchaseReceipt {
  id: string;
  invoiceNumber: string;
  /** Día en que llegó, `YYYY-MM-DD`. */
  receivedOn: string;
  /** Cuándo se cargó al inventario; `null` = carga pendiente. */
  loadedAt: string | null;
  createdAt: string;
  items: {
    productId: string;
    productCode: string;
    productName: string;
    quantity: number;
    /** Cómo vino partido en lotes (HU-38). */
    lots: ReceiptLot[];
  }[];
  /** Factura del proveedor adjunta (sin los bytes), o `null` si no tiene. */
  invoiceFile: { name: string; mimeType: string; uploadedAt: string } | null;
}

/** Fila del historial de pedidos (HU-22). */
export interface PurchaseOrderSummary {
  id: string;
  /** Consecutivo para las personas; se muestra como PED-0007. */
  number: number;
  supplierId: string;
  supplierName: string;
  status: PurchaseOrderStatus;
  total: string;
  itemCount: number;
  /** Nombres de los productos del pedido, en orden alfabético. */
  productNames: string[];
  /** Fecha y hora del pedido, ISO 8601. */
  createdAt: string;
  /** Día en que se completó o se concluyó (`YYYY-MM-DD`), o `null`. */
  receivedOn: string | null;
  /** Entregas que todavía no se cargaron al inventario. */
  pendingLoads: number;
  /** Números de factura de sus entregas (para buscar el pedido por factura). */
  invoiceNumbers: string[];
}

/** Detalle completo: lo que muestra el historial y lo que lleva el PDF (HU-24). */
export interface PurchaseOrder extends PurchaseOrderSummary {
  supplierPhone: string | null;
  supplierEmail: string | null;
  notes: string | null;
  items: PurchaseOrderItem[];
  /** Entregas, de la más reciente a la más antigua. */
  receipts: PurchaseReceipt[];
}

/** Cuerpo que acepta la API al registrar un pedido. El costo lo pone el backend. */
export interface PurchaseOrderPayload {
  supplierId: string;
  notes: string | null;
  items: { productId: string; quantity: number }[];
}

/** Cuerpo que acepta la API al registrar una entrega (HU-38). */
export interface ReceiveOrderPayload {
  invoiceNumber: string;
  /** `YYYY-MM-DD`: el día en que llegó. */
  receivedOn: string;
  /** `true`: cargar ya al inventario; `false`: dejar la carga pendiente. */
  loadNow: boolean;
  /**
   * Lo que llegó de cada producto; 0 = no vino en esta entrega. `lots`: cómo
   * vino partido (suman `quantity`); un producto que no vence puede omitirlos
   * y el lote es la factura.
   */
  items: { productId: string; quantity: number; lots?: ReceiptLot[] }[];
}

/** Producto sugerido para pedir (HU-23), con cuánto pedir y a qué costo. */
export interface OrderSuggestionItem {
  productId: string;
  productCode: string;
  productName: string;
  stock: number;
  minStock: number;
  maxStock: number;
  /** Cuánto pedir: hasta el máximo o, sin máximo, hasta pasar el mínimo. */
  suggestedQuantity: number;
  /** Costo acordado con el proveedor del grupo; `null` en «Sin proveedor». */
  unitCost: string | null;
}

/**
 * Productos sugeridos de un mismo proveedor (HU-23). «Sin proveedor» tiene
 * `supplierId` y `supplierName` en `null`, no tiene total y va al final.
 */
export interface OrderSuggestionGroup {
  supplierId: string | null;
  supplierName: string | null;
  items: OrderSuggestionItem[];
  /** Suma de cantidad sugerida × costo; `null` en «Sin proveedor». */
  estimatedTotal: string | null;
}
