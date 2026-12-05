# Ventas y clientes

Historias: HU-16 a HU-20, HU-34 a HU-37 (HU-19: abonos a fiados; HU-36: historial de
compras por cliente). Volver al [índice de la guía](README.md).

## 1. Qué hace

- **Caja** (Ventas › Caja): escanear o buscar productos, armar el carrito, cobrar en
  efectivo, tarjeta o fiado y entregar el comprobante (HU-16 a HU-18, HU-34).
- **Historial del día** (Ventas › Historial del día): las ventas de un día, filtradas
  por método de pago (HU-20), con las mismas piezas que Pedidos y Proveedores:
  - filtros (día y método de pago) en el mismo panel que Reportes (`FilterField`),
    con «Al día» / «Actualizando…» y «↻ Actualizar» a la derecha;
  - columnas en orden: N.º, hora, cliente, productos, pago, estado (insignia con su
    palabra: «Completada», «Con devolución», «Devuelta», «Anulada») y total (si cambió,
    debajo «de ₡X», el original);
  - en la celda de productos, el primero y «+N más», que abre solo esa lista en una
    ventana de 4 en 4 (`SaleProductsModal.tsx`): la fila no crece;
  - los totales del día en el panel de cifras de Reportes (`.report-totals` +
    `.stat-tile`): «Total efectivo del día» grande y, al lado, «Total original»,
    «Devoluciones y anulaciones» (`dayAdjustments`: original − efectivo) y «Ventas
    registradas»; no dependen del filtro ni de la página;
  - «Ver venta» (`SaleDetailModal.tsx`, también desde el historial del cliente): arriba el
    resumen como panel de cifras (total grande, «de ₡X original» si hubo ajustes; estado,
    pago, cliente, fecha y, en efectivo, recibido y vuelto), los productos en tabla y, solo
    si los hay, las devoluciones y anulaciones en otra tabla;
  - por fila, solo «Ver venta» (el detalle completo): ahí están «Abrir comprobante»
    (HU-34) y «Anular o devolver», sin repetir botones en la fila;
  - páginas de 15 armadas en el servidor con `Pagination`; mientras llega otra página
    se ve la anterior atenuada.
- **Devolver o anular** una venta (HU-35): desde «Ver venta» › «Anular o devolver»
  (se decide viendo la venta completa); devuelve las unidades al stock y deja
  constancia.
- **Clientes** (HU-18, HU-19): lista paginada con buscador y «+ Nuevo cliente». Cada fila
  muestra la deuda y tres acciones a la vista:
  - **Registrar abono**: abre el formulario (monto, fecha, nota y a qué fiado se aplica).
    Antes de confirmar muestra la deuda, el nuevo saldo y a qué fiados se aplicará; si el
    pago supera la deuda lo advierte con la diferencia y no deja confirmar. Se apaga, con
    «Este cliente no tiene deuda.», si el cliente no debe nada. «Cancelar» vuelve a la lista.
  - **Ver cuenta**: una ventana con, arriba, el panel de cifras del sistema
    (`.report-totals`): la deuda actual en grande con su estado («Con deuda» o
    «Saldado») y, al lado, total abonado, fiados pendientes y teléfono. Debajo, los
    fiados (los que se deben primero; columnas Fiado, Fecha, Monto —el vigente y, solo
    si hubo devoluciones, «de ₡X original» debajo—, Abonado, Pendiente y Estado:
    Pendiente, Pago parcial o Saldado) y el historial de abonos (Fecha del pago, Monto,
    Fiados abonados —una etiqueta `#N · ₡X` por fiado; si son más de tres, «+N más»
    despliega el resto en la misma fila— y Nota). Ambas tablas van de 4 en 4; la de
    abonos tiene columnas de ancho fijo (`.table--fixed`) para que no se muevan al
    cambiar de página. Desde ahí también se registra el abono, y «Cancelar» vuelve a la
    cuenta.
  - **Ver historial** (HU-36): una ventana con todas las compras relacionadas al cliente,
    distinguiendo contado, fiados pendientes (incluidos los pagos parciales) y fiados
    pagados. Cada dato va en su columna, sin frases: Tipo (Contado con el medio de pago
    debajo, o Fiado), Estado (el de la venta y, si es fiado, el del fiado, apilados),
    Pendiente (lo que se debe, con «Abonado ₡X» debajo; «—» al contado) y Total. La
    segunda línea pequeña de una celda usa la clase común `.cell-note` (la misma del
    «de ₡X» del historial del día). La tabla va de la compra más reciente a la más
    antigua, de 4 en 4 en el servidor; los productos adicionales abren su ventana «+N más» y «Ver venta» abre el
    detalle reutilizado del historial del día. Si no tiene compras, se indica
    «Este cliente no tiene compras registradas».
  Tras un abono el saldo se actualiza solo, sin recargar la página.
  La caja permite asociar opcionalmente un cliente a las compras al contado, sin cambiar
  el cobro; para los fiados el cliente sigue siendo obligatorio.
- **Inicio**: «Lo urgente hoy» (como mucho tres urgencias con su acción) y el resumen
  de ventas de hoy (HU-37). La barra de comandos `Ctrl + K` está en todas las pantallas.

**Regla de oro del módulo:** el navegador solo **propone** la venta. Precio, total,
stock y vuelto los decide el servidor con los datos de la base.

## 2. Flujo de información

Ventas exige el permiso `sales` y Clientes, `customers` (Encargado y Cajero).

### Confirmar una venta (HU-16 a HU-18)

```text
Entrada   use-pos.ts: { items: [{ productId, quantity }], paymentMethod,
                        cashReceived?, customerId?, idempotencyKey }
   │
   ▼  POST /api/sales
routes/sales.routes.ts → controllers/sales.controller.ts (valida con Zod)
   ▼
services/sales.service.ts → createSale()
   │   1. junta el mismo producto repetido en una sola línea
   │   2. ¿existe, está activo y alcanza el stock? si no → 404 / 409
   │   3. calcula el total con el precio ACTUAL del catálogo (en céntimos)
   │   4. validatePayment: efectivo ≥ total · tarjeta sin monto · fiado con cliente activo
   ▼
repositories/sales.repository.ts → createSale(), en UNA transacción:
   │   número consecutivo del negocio (nextDocumentNumber: Venta #12) → Sale
   │   por cada línea: UPDATE stock = stock − cantidad WHERE stock ≥ cantidad
   │                   → SaleItem (precio y costo de ese momento) → movimiento EXIT
   │   si el precio cambió mientras tanto → se revierte todo (409 «El precio cambió»)
   ▼
Responde  201 { data: venta + vuelto + saldo del cliente }  → ReceiptModal (comprobante)
```

**Por qué la llave de idempotencia.** Si la red falla después de cobrar y la caja
reintenta, la misma `idempotencyKey` (un UUID creado en `use-pos.ts`) hace que el
servidor devuelva la venta ya guardada en lugar de cobrar y descontar dos veces.

**Por qué `WHERE stock >= cantidad`.** Si dos cajas venden la última unidad a la vez,
la base deja pasar solo una; la otra recibe «Stock insuficiente: otra venta se llevó
las unidades».

### Otras rutas

| Ruta | Para qué |
| --- | --- |
| `GET /api/sales/lookup?code=` | Producto por código o código de barras (lector) |
| `GET /api/sales/products?search=` | Búsqueda manual si el lector no reconoce el código |
| `GET /api/sales/daily-history?date=&paymentMethod=&page=` | Historial del día, paginado (HU-20) |
| `GET /api/sales/daily-summary` | Totales de hoy por método de pago (Inicio, HU-37) |
| `GET /api/sales/:id` | Una venta con sus líneas (detalle y reimpresión del comprobante) |
| `POST /api/sales/:id/adjustments` | Devolver productos o anular la venta (HU-35) |
| `GET /api/customers` · `POST` | Clientes activos con su saldo · crear cliente (nombre y teléfono) |
| `GET /api/customers/:id/credit` | Deuda del cliente y sus fiados, cada uno con lo abonado y lo pendiente (HU-19) |
| `GET /api/customers/:id/payments?page=&pageSize=` | Una página del historial de abonos, del más reciente al más antiguo (HU-19) |
| `POST /api/customers/:id/payments` | Registrar un abono; reparte entre los fiados más antiguos o a uno elegido (HU-19) |
| `GET /api/customers/:id/history?type=&page=` | Historial de compras; `type` separa contado, fiados pendientes o pagados, 4 por página (HU-36) |

### Registrar un abono (HU-19)

En Clientes, el botón «Registrar abono» de la fila del cliente (o el de «Ver cuenta») abre
el formulario: monto, fecha (hoy por defecto, nunca futura), nota y a qué se aplica (los
fiados más antiguos primero, o uno elegido).

```text
Entrada   PaymentModal.tsx: { idempotencyKey, amount, paymentDate, notes?, saleId? }
   │      (antes de confirmar: deuda, nuevo saldo, a qué fiados va; si supera la deuda,
   │       avisa la diferencia y no deja confirmar)
   ▼  POST /api/customers/:id/payments
routes/customers.routes.ts → controllers/credit.controller.ts (valida con Zod)
   ▼
services/credit.service.ts → registerPayment()   fecha válida · huella de lo pedido
   ▼
repositories/credit.repository.ts → recordPayment(), en UNA transacción:
   │   bloquea al cliente y sus fiados (FOR UPDATE) y vuelve a leer ventas y abonos
   │   services/credit.ts → decidePayment(): reparte FIFO o al fiado elegido;
   │                        más de lo adeudado → 409, no se guarda nada
   │   CreditPaymentOperation (el abono tal como se hizo) + un CreditPayment por fiado
   ▼
Responde  201 { payment, credit (deuda actualizada), replayed: false }
          200 con replayed: true si esa llave ya estaba guardada con los mismos datos
```

- **Liquidación.** Un fiado queda «Saldado» cuando lo abonado cubre su importe vigente
  (ya descontadas las devoluciones de HU-35); la cuenta, cuando la deuda llega a cero.
  Un pago exacto la salda.
- **Idempotencia.** Cada intento lleva su llave (`newKey()` de `use-pos.ts`): un doble
  clic o un reintento con la misma llave no cobra dos veces; la misma llave con otro
  monto se rechaza (409). Cambiar lo escrito en el formulario genera una llave nueva.
- **Saldo.** No se guarda: es ventas a crédito vigentes − abonos. Tras el abono, la lista
  y la cuenta vuelven a pedirlo al servidor, sin recargar la página.
- **Consultas.** `GET /api/customers/:id/credit` (deuda y fiados) y
  `GET /api/customers/:id/payments?page=&pageSize=` (historial, 4 por página por defecto).
  Todo con el permiso `customers` y el negocio de la sesión.

### Historial de compras por cliente (HU-36)

La búsqueda existente de Clientes elige a la persona; «Ver historial» abre una ventana
con `GET /api/customers/:id/history?type=&page=`. El permiso `customers` se valida en el
servidor y tanto el cliente como sus ventas se filtran por el negocio de la sesión. Un
cliente inexistente o de otro negocio responde 404.

El servidor devuelve cuatro filas por página y las ordena por `createdAt desc, id desc`;
el filtro `type` también cuenta y página solo las compras de la categoría pedida:
`CASH` incluye efectivo y tarjeta, `CREDIT_PENDING` incluye fiados sin liquidar (también
parciales) y `CREDIT_SETTLED` los que ya no tienen saldo. Cada fila conserva los importes
del momento de la venta, el estado de la venta y, para un fiado, los importes abonado y
pendiente. Los abonos se agregan por la venta de la página, sin cargar todo el historial.

El pago contado puede asociarse opcionalmente a un cliente en la caja. El fiado mantiene
su regla: requiere un cliente activo. Las ventas al contado sin cliente elegido siguen
funcionando igual y no aparecen en la ficha de ningún cliente.

### Devolver o anular (HU-35)

```text
POST /api/sales/:id/adjustments  { type: RETURN | VOID, reason, items? }
  en una transacción: SaleAdjustment (quién, cuándo, por qué)
                    + el stock vuelve (movimiento ENTRY «Devolución venta #12: …»)
                    + baja el total de la venta
  estado: PARTIALLY_RETURNED → RETURNED cuando ya no queda nada; VOID no admite más
```

### En el navegador

```text
pages/SalesPage.tsx                 pestañas «Caja» e «Historial del día»
  ├─ use-pos.ts                     el estado de la caja: carrito, pago, confirmar
  ├─ ScannerBar.tsx / barcode-scanner.ts   el lector de código de barras
  ├─ CartTable.tsx / cart.ts        el carrito y sus cálculos
  ├─ CheckoutPanel.tsx / cash-suggestions.ts   cobro y montos rápidos
  ├─ TotalBar.tsx                   «Total a cobrar» fijo abajo en tablet, mientras el cobro no se ve
  ├─ CustomerPicker.tsx             cliente requerido para fiar u opcional al contado (HU-36)
  ├─ ReceiptModal.tsx / SaleReceipt.tsx       comprobante para imprimir
  └─ SalesHistory.tsx / SaleProductsModal.tsx / SaleDetailModal.tsx / SaleAdjustmentModal.tsx
pages/CustomersPage.tsx → features/customers/CustomersSection.tsx   lista, acciones por fila, ventanas
  ├─ CustomerHistoryModal.tsx   historial de compras (4 por página, filtrado en servidor)
  ├─ CustomerAccountModal.tsx / PaymentHistory.tsx   la cuenta (fiados de 4 en 4) y el historial pedido al servidor
  ├─ CustomerPaymentFlow.tsx / PaymentModal.tsx      el formulario de abono (el mismo desde la fila y desde la cuenta)
  └─ use-customer-credit.ts / payment-preview.ts     la deuda del servidor y la vista previa del abono
pages/DashboardPage.tsx → features/dashboard/
  ├─ use-dashboard.ts          alertas, facturas sin cargar, pedidos y ventas del día (cada 15 s)
  ├─ dashboard-urgencies.ts    arma y ordena las urgencias (sin React)
  └─ UrgentToday.tsx           las tres primeras, «Ver todo», «¡Está al día!» y las acciones
layouts/MainLayout.tsx → features/command-bar/ (commands.ts, CommandBar.tsx)   Ctrl + K
```

## 3. Librerías

| Librería | Qué resuelve aquí |
| --- | --- |
| **Prisma** (`$transaction` + SQL) | Que la venta, el descuento de stock y los movimientos se guarden juntos o ninguno, y que el stock no quede negativo |
| **Zod** | Que no llegue una venta sin productos, con cantidades inválidas o montos con más de 2 decimales |
| **`crypto.randomUUID`** (navegador) | La llave de idempotencia de cada venta |
| **`window.print()`** (navegador) | Imprimir el comprobante o guardarlo como PDF, sin librería extra |

El lector de código de barras no necesita librería: se comporta como un teclado muy
rápido que termina con Enter (`barcode-scanner.ts`).

## 4. Cálculos

### Total de la venta (`createSale` en el servidor, `cartTotal` en la pantalla)

```text
Línea   = cantidad × precio actual         (en céntimos: ₡1 250,50 = 125 050)
Leche   = 2 × ₡1 250,50 = ₡2 501,00
Pan     = 3 × ₡  800,00 = ₡2 400,00
Total   = ₡4 901,00
```

La pantalla calcula lo mismo para mostrarlo mientras se arma el carrito
(`frontend/src/features/sales/cents.ts`); el que se guarda es el del servidor.

### Vuelto (`withDerived`)

```text
Vuelto = efectivo recibido − total = ₡5 000,00 − ₡4 901,00 = ₡99,00
```

No se guarda: se calcula cada vez a partir de lo recibido y el total original.

### Montos rápidos del efectivo (`cashSuggestions`)

El total exacto y el total redondeado hacia arriba a cada billete (₡1 000, ₡2 000,
₡5 000, ₡10 000, ₡20 000), sin repetir y hasta 4 opciones:

```text
Total ₡3 900 → ₡3 900 · ₡4 000 · ₡5 000 · ₡10 000
```

### Saldo del cliente y reparto de un abono (`creditBalance`, `services/credit.ts`)

```text
Saldo = ventas a crédito − abonos = ₡12 000,00 − ₡5 000,00 = ₡7 000,00
```

Un abono se reparte entre los fiados más antiguos primero (o va al fiado elegido), y nunca puede
superar la deuda:

```text
Fiados pendientes: #12 ₡6 000 y #15 ₡3 000        Abono: ₡7 000
→ #12 recibe ₡6 000 (saldado) y #15 recibe ₡1 000 (le quedan ₡2 000)
```

### Lector de código de barras (`WedgeBuffer`, `hasValidGtinCheckDigit`)

- Es una **ráfaga** si entre tecla y tecla pasan 80 ms o menos y tiene 4 caracteres o
  más; una persona tecleando es más lenta y no dispara la búsqueda.
- Un código de 8, 12, 13 o 14 dígitos se revisa con el dígito de control (mismo
  cálculo de pesos 1 y 3 que en [Productos e inventario](productos-e-inventario.md)).
- **Cola de lecturas** (`scan` en `use-pos.ts`): cada lectura espera a la anterior
  y se agrega en el orden en que se leyó. El campo y el Enter siguen activos
  mientras se busca («Buscando…»), así que escanear rápido o con la red lenta no
  pierde productos. Mientras quede una lectura en cola no se puede finalizar la
  venta: el producto que falta entraría a la siguiente.

### Día del negocio (`getDailyHistory`, `getDailySummary`)

Costa Rica está en UTC−6 todo el año, así que el día va de las 06:00 UTC a las 06:00
UTC del día siguiente. Una venta a las 11:30 p. m. hora local cuenta en ese día y no
en el siguiente.

### Inicio (`dashboard-urgencies.ts`)

```text
Urgencias, de más grave a menos grave (a igual gravedad, en este orden):
  Crítico   productos vencidos · sin stock (alguno en 0)
  Atención  stock en su mínimo · facturas sin cargar (HU-38) · vencen en < 15 días
  Aviso     pedidos que esperan mercadería
Se ven las 3 primeras; el resto, en «Ver todo (N)».
```

Ejemplo: 1 vencido, el café en 0 y una factura sin cargar → se ven esas tres; si
además algo vence en 5 días, aparece «Ver todo (4)».

**El panel no guarda nada.** «Revisar y cargar» de una factura sin cargar lleva a su
verificación en Movimientos (`/movimientos?pedido=…&entrega=…&desde=panel`, armada por
`loadReceiptsPath`): ahí se ve el pedido, la factura y lo que entra, y recién con «Sí,
cargar al inventario» sube el stock; «Cancelar» vuelve al panel. Con varias facturas,
«Elegir y cargar» abre «Carga de pedido» (`?carga=1`) para elegir cuál. Antes el botón
cargaba directo, y un clic por error subía el stock sin que nadie lo revisara.

## 5. Dónde buscar cuando algo falla

| Síntoma | Dónde mirar |
| --- | --- |
| «El precio de … cambió» | Alguien editó el precio mientras se cobraba: volver a agregar el producto |
| «Stock insuficiente: otra venta se llevó las unidades» | `sales.repository.ts` (`createSale`): otra caja vendió primero |
| La venta se registró dos veces | La llave de idempotencia en `use-pos.ts` (debe ser la misma en el reintento) |
| El lector no agrega el producto | `barcode-scanner.ts` (¿el foco está en un campo de texto?) y `GET /api/sales/lookup` |
| Un producto escaneado rápido no entró | La cola de lecturas en `use-pos.ts` (`scan`); el botón «Agregar» nunca se deshabilita, porque con el botón por omisión deshabilitado el navegador ignora el Enter |
| El total del día no coincide con el historial | El rango de fechas en `sales.service.ts` (UTC−6) |
| El saldo del cliente no cuadra | `customers.repository.ts` (`getCreditTotals`) y las devoluciones de ventas a crédito |
| No encuentro cómo registrar un abono | Clientes › botón «Registrar abono» en la fila del cliente (apagado si no debe nada) |
| «El pago supera la deuda pendiente» | Es la regla de HU-19: no hay saldos a favor. `credit.ts` (`decidePayment`) y la vista previa en `payment-preview.ts` |
| El abono se registró dos veces | La llave de idempotencia de `PaymentModal.tsx` y `CreditRepository.recordPayment` (una transacción por abono) |
| No se puede devolver una venta | Ya está anulada o devuelta del todo: `adjustSale` |
| En tablet no se ve «Total a cobrar» | `TotalBar.tsx`: la barra aparece solo cuando el visor del cobro (`pos-total-display`) no se ve entero; «Ir a cobrar» baja hasta él. En computadora nunca aparece |
| No aparece una compra al contado en el historial del cliente | Revisar que se haya elegido el cliente opcional en la caja y que la venta guarde `customerId` |

Pruebas: `backend/src/**/sales*.test.ts`, `sales-history.service.test.ts`,
`credit*.test.ts` y `e2e/tests/hu-16-17-18-ventas.spec.ts`, `hu-19-…`, `hu-20-…`,
`hu-34-…`, `hu-36-historial-cliente.spec.ts`.
