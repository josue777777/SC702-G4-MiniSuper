# Pedidos y proveedores

Historias: HU-21, HU-22, HU-23, HU-24 y la recepción de HU-38 (pendientes: HU-39 y,
de HU-38, los lotes con vencimiento y la entrada desde Movimientos). Volver al
[índice de la guía](README.md).

## 1. Qué hace

- **Proveedores**: a quién se le compra y qué productos le suministra cada uno, con el
  costo acordado (HU-21).
- **Pedidos**: armar un pedido a un proveedor con sus productos y cantidades, ver el
  historial filtrado por proveedor (HU-22) y abrir el documento para imprimirlo o
  guardarlo como PDF (HU-24).
- **Entregas** (HU-38): un pedido se recibe en una o varias entregas, cada una con su
  **factura**, el **día real** en que llegó y la cantidad real de cada producto. El
  pedido queda «Parcial» y sigue abierto hasta que llega todo o se **da por
  concluido**. Al registrar una entrega se elige: **cargarla ya al inventario** o
  **dejar la carga pendiente** y confirmarla después (botón «Cargar al inventario»
  en esa factura; el historial avisa «Carga pendiente»).
- **Registrar entrega** (HU-38): en «Ver pedido», «📦 Registrar entrega» abre su ventana
  AQUÍ, sobre «Ver pedido» (sin salir de Pedidos). Quien usa el sistema decide a dónde va:
  - «Cancelar» vuelve a «Ver pedido», sin guardar nada;
  - «Registrar y dejar la carga pendiente» guarda la entrega y vuelve a «Ver pedido»,
    donde la entrega queda con su botón «Cargar al inventario»;
  - «Registrar y cargar al inventario» guarda la entrega y lleva a Movimientos ›
    «Carga de pedido» con la entrega ya en pantalla, para una última verificación
    («¿Está seguro…?»): ahí sube el stock. «Cargar al inventario» de una entrega
    pendiente lleva al mismo lugar. «Cancelar» en la verificación vuelve a «Ver pedido»
    (`/orders?pedido=<id>` reabre el pedido).

  Ver `docs/guia/productos-e-inventario.md`.
- **Comparar costos** (HU-39): en Inventario, con el producto marcado, «⚖ Comparar costos»
  muestra el costo de cada proveedor activo que lo suministra, del más barato al más caro:
  «Más barato» y cuánto más cuesta cada uno, con la fecha del costo. Es siempre el
  **último costo registrado**: el de Proveedores › Editar o el de la última compra directa
  (Movimientos › Ingreso). Con un solo proveedor lo dice: no hay con quién comparar.
  Cada proveedor que no es el principal tiene «Usar como principal»: cierra la
  comparación y abre «Modificar producto» con ese proveedor ya elegido y su costo en
  «Precio de compra»; junto al selector dice qué va a pasar («El precio de compra baja de
  ₡980,00 a ₡950,00 (₡30,00 menos por unidad), lo que cobra …; … queda como proveedor
  secundario, con su costo»). Nada cambia
  hasta «Guardar cambios» (y solo si el rol puede modificar productos). Ver «Cambiar el
  proveedor principal» más abajo.
- **Lotes con vencimiento** (HU-38): en «Registrar entrega» cada producto lleva su
  **lote** y, si vence, su **fecha de vencimiento**, en la misma fila. Si llegó en
  varios lotes, «Partir en lotes» abre una ventana solo para ese producto (lote,
  vence, unidades; de 4 en 4) y la fila resume «N lotes», la suma y el que vence
  primero. Un producto marcado **«No vence»** (Inventario › Editar › Existencias) no
  pide fecha y, si no se escribe el lote, su lote es el número de factura.
- **Proveedores › Editar**: los productos que suministra se agregan buscándolos
  («Agregar producto que suministra», sin lista desplegable del catálogo), se ven de 4 en 4
  con buscador y se quitan con «Quitar» (los de proveedor principal se cambian en
  Inventario). «N productos» de la tabla abre solo esa lista, también de 4 en 4.
  El producto que se agrega queda en la primera fila con la marca «Nuevo» hasta guardar; al
  volver a abrir, los asociados más recientes salen primero (`addedAt` de
  `SupplierProductDto`, que ordena `toSupplierFormValues`; el resto de la API sigue por nombre).
  Un producto que se desactivó después de asociarlo se ve con «Inactivo» y se conserva con
  su costo al guardar (`assertProductsAreUsable` solo exige activos a los productos nuevos);
  agregar uno desactivado que el proveedor no tenía responde 400.
- **«N productos» en el historial**: abre solo la lista de productos del pedido (lo pedido y
  lo recibido), de 4 en 4 (`OrderProductsModal.tsx`). El pedido completo es «Ver pedido».
- **«Pedir» desde el panel**: en «Stock bajo» (HU-08) cada producto tiene «Pedir» (permiso
  `purchasing`), que llega a `/orders?sugerir=<id>` y abre esta misma sugerencia en el
  proveedor de ese producto, con el producto buscado (`findSuggestedProduct`). De ahí, el
  camino de siempre: «Crear pedido» abre el formulario lleno para revisarlo.
- **Sugerencia de pedido** (HU-23): «✨ Sugerir pedido», junto a «+ Nuevo pedido», abre una
  ventana con los productos en su mínimo o por debajo (la misma regla de la alerta de stock
  bajo, HU-08), un proveedor a la vez: «IMPERIAL (3)» en el selector y «Sin proveedor» al
  final. Cada producto muestra stock / mínimo, su estado («Bajo», «Agotado»), la cantidad
  sugerida, la cantidad a pedir (se puede cambiar), el costo acordado y el subtotal; abajo, el
  **total estimado** de ese proveedor. De 4 en 4, con buscador por nombre o código (un
  proveedor puede tener decenas de productos en su mínimo); el buscador solo cambia lo que se
  ve, el total es siempre el del proveedor completo. Lo escrito se conserva al cambiar de
  página, de búsqueda o de proveedor. «Crear pedido a …» no guarda nada: abre «Nuevo pedido»
  ENCIMA, ya lleno y con esos productos primero (`chosenFirst`), para revisarlo y generarlo
  sin buscarlos entre todo el catálogo del proveedor. Ahí «Cancelar» vuelve a la sugerencia con lo escrito; al generar
  el pedido se cierran las dos y se abre «Ver pedido». «Sin proveedor» no se puede pedir: lleva
  a Inventario para asignarle uno. Si nada está bajo el mínimo, la ventana lo dice («No hay
  sugerencias pendientes…»). El «?» de la ventana («¿Cómo funciona la sugerencia?») resume
  estas reglas; si cambian aquí, cambian allí.
- **Nuevo pedido**: al elegir el proveedor, sus productos se ven de 4 en 4 con un buscador
  (`MODAL_PAGE_SIZE`, la regla de las listas en una ventana); las cantidades escritas se
  conservan al cambiar de página o de búsqueda y el total suma todo el pedido.
- **Documento del pedido** (Imprimir / Guardar PDF): encabezado y pie con los datos del
  negocio y su logo (`features/business/BusinessDocument.tsx`), y la constancia con
  «Generado por» (el usuario), «Fecha de recepción» y «Firma». En pantalla, «Ver pedido»
  muestra la información sin esa constancia.
- **Factura del proveedor** (HU-38): al registrar la entrega se puede adjuntar el PDF
  o la foto de la factura del proveedor; se ve al lado de las cantidades mientras se
  anotan. Si no se adjuntó, en «Ver pedido» › Entregas cada factura tiene «📎 Adjuntar
  factura» o «📄 Ver factura proveedor», junto a «Cargar al inventario».
- **Historial** con filtros que se aplican solos: buscador (PED-0007, factura,
  proveedor o producto), proveedor, estado (también «Con carga pendiente») y período.
  Van en el mismo panel que Reportes (`FilterField`, etiqueta arriba de cada campo)
  y «Limpiar filtros» queda a la derecha.

En el menú es una sola entrada, **Pedidos**, con dos pestañas: «Pedidos» y
«Proveedores» (`/orders?seccion=proveedores`). Las dos usan el permiso `purchasing`
(Encargado y Bodega).

## 2. Flujo de información

### Crear un pedido (HU-24)

```text
Entrada   PurchaseOrderForm.tsx: proveedor + { productId, quantity } por línea
          (el costo NO lo manda la pantalla)
   │
   ▼  POST /api/purchase-orders
routes/purchase-orders.routes.ts → controllers/purchase-orders.controller.ts
   │   valida con validators/purchase-orders.validator.ts
   ▼
services/purchase-orders.service.ts → createOrder()
   │   1. busca el catálogo del proveedor (findSupplierCatalog); si no existe o está
   │      inactivo → 400
   │   2. a cada línea le pone el costo ACORDADO con ese proveedor; un producto que
   │      el proveedor no suministra → 400
   │   3. calcula el total (calculateTotal)
   ▼
repositories/purchase-orders.repository.ts → create()
   │   en una transacción: toma el consecutivo (nextDocumentNumber → PED-0007),
   │   guarda el pedido PENDING y sus líneas
   ▼
Responde  201 { data: PurchaseOrderDto }  →  la pantalla lo agrega al historial
```

**Por qué el costo lo pone el servidor.** Si lo mandara la pantalla, alguien podría
cambiarlo en la petición. El servidor usa el costo guardado en `SupplierProduct`.

### Registrar una entrega (HU-38)

```text
Entrada   ReceiveOrderModal.tsx: { invoiceNumber, receivedOn, loadNow,
            items: [{ productId, quantity, lots: [{ lotNumber, expirationDate, quantity }] }] }
   ▼  POST /api/purchase-orders/:id/receipts
services/purchase-orders.service.ts → receiveOrder()
   │   reglas: pedido abierto; fecha no futura ni anterior al pedido; solo productos
   │   del pedido; nunca más de lo que falta; las líneas en 0 no se guardan;
   │   resolveReceiptLots(): lotes que suman lo que llegó, sin repetir; si vence,
   │   lote y fecha en cada uno (no vencido el día que llegó); si no vence, sin
   │   fecha y, sin lote escrito, el lote es la factura
   ▼
repositories/purchase-orders.repository.ts → receive()   (una sola transacción)
   │   1. suma lo recibido a cada línea SOLO si nadie la cambió (si no → 409)
   │   2. guarda PurchaseReceipt + PurchaseReceiptItem + PurchaseReceiptItemLot
   │      (factura única en el pedido)
   │   3. estado: RECEIVED si llegó todo (con la fecha real), si no PARTIAL
   │   4. si loadNow: loadReceiptStock() → por producto: crea sus ProductLot,
   │      sube el stock, crea la InventoryMovement ENTRY (motivo «Recepción
   │      PED-0007 · Factura F-120», la entrega enlazada) y liga los lotes a esa
   │      entrada; la fecha del producto pasa a ser la del lote que vence primero
   ▼
Responde  201 { data: PurchaseOrderDto }  (con receipts, receivedQuantity y pendingQuantity)
```

La carga pendiente se confirma con `POST /:id/receipts/:receiptId/load`.
`loadReceiptStock()` marca la entrega como cargada **solo si seguía pendiente**: si
dos personas confirman a la vez, el stock se suma una vez y la otra recibe 409.

### Sugerencia de pedido (HU-23)

```text
Entrada   OrderSuggestionModal.tsx al abrirse (no envía nada: el negocio sale de la sesión)
   ▼  GET /api/purchase-orders/suggestions        (permiso purchasing)
routes/purchase-orders.routes.ts  (va antes de /:id) → controller.suggestions()
   ▼
services/purchase-orders.service.ts → listSuggestions() → groupSuggestions()
   │   por producto: chooseSupplier() elige a quién pedir y suggestedQuantity() cuánto;
   │   un grupo por proveedor (por nombre) con calculateTotal(); «Sin proveedor» al final
   ▼
repositories/purchase-orders.repository.ts → listLowStockCandidates()
   │   UNA consulta: lowStockWhere() (repositories/low-stock.ts) compara stock y mínimo
   │   en PostgreSQL y trae los proveedores ACTIVOS de cada producto con su costo
   ▼
Responde  200 { data: OrderSuggestionGroup[] }   ([] si nada está bajo el mínimo)
```

En la ventana, «Crear pedido a …» llama a `OrdersSection`, que abre `PurchaseOrderForm`
con `initialSupplierId` e `initialQuantities`; `chosenFirst` (en `purchase-order-form.ts`)
pone primero los productos que traen cantidad, con las cantidades con que abre (las filas no
saltan mientras se escribe). El pedido se guarda con el mismo
`POST /api/purchase-orders` de HU-24: el costo lo vuelve a poner el servidor.

### Otras rutas

| Ruta | Para qué |
| --- | --- |
| `GET /api/purchase-orders?supplierId=` | Historial, filtrable por proveedor (HU-22) |
| `GET /api/suppliers/costs/:productId` | Comparar el costo de un producto entre sus proveedores activos (HU-39) |
| `GET /api/purchase-orders/:id` | Un pedido con sus líneas y sus entregas: el documento «Ver pedido» |
| `POST /api/purchase-orders/:id/receipts/:receiptId/load` | Cargar al inventario una entrega pendiente (HU-38) |
| `POST /api/purchase-orders/:id/close` | Dar por concluido un pedido que llegó en parte (HU-38) |
| `PUT /api/purchase-orders/:id/receipts/:receiptId/invoice` · `GET` | Adjuntar (o reemplazar) y ver la factura del proveedor: PDF, PNG, JPG o WEBP hasta 5 MB; el nombre viaja en `X-File-Name`. Se revisa la firma del archivo (`utils/invoice-file.ts`) |
| `GET /api/suppliers` · `POST` · `PATCH /:id` | Lista, alta y edición de proveedores con sus productos (HU-21) |

### En el navegador

```text
pages/OrdersPage.tsx                     las pestañas (la elegida va en ?seccion=)
  ├─ features/purchase-orders/OrdersSection.tsx
  │    ├─ use-purchase-orders.ts          carga pedidos y proveedores, crea, abre
  │    ├─ PurchaseOrderForm.tsx            el formulario (purchase-order-form.ts calcula);
  │    │                                   desde la sugerencia abre ya lleno (HU-23)
  │    ├─ OrderSuggestionModal.tsx         «Sugerencia de pedido» (order-suggestion.ts: grupos y
  │    │                                   cantidades iniciales; estado con products/stock-status.ts)
  │    ├─ PurchaseOrderHistory.tsx         la lista paginada y el filtro por proveedor
  │    ├─ PurchaseOrderDetail.tsx          el documento en un Modal, con «Imprimir»,
  │    │                                   «Etiquetas» (una por unidad pedida, HU-07) y
  │    │                                   las entregas con «Cargar al inventario» (HU-38)
  │    ├─ ReceiveOrderModal.tsx            registrar una entrega (factura, fecha, cantidades,
  │    │                                   lote y vencimiento, archivo con su vista previa)
  │    ├─ ReceiptLotsModal.tsx / receipt-lots.ts   «Partir en lotes» y sus reglas
  │    ├─ InvoicePreview.tsx / invoice-file.ts   visor (PDF o imagen) y reglas del archivo
  │    └─ order-filters.ts                 filtros del historial (estado, período, buscador)
  └─ features/suppliers/SuppliersSection.tsx
       ├─ use-suppliers.ts                  carga, crea y edita
       ├─ SupplierForm.tsx / SupplierTable.tsx
       └─ SupplierProductsModal.tsx         los productos de un proveedor, en una ventana
```

El PDF no lo genera el servidor: «Imprimir» usa el diálogo del navegador
(`window.print()`), que permite elegir «Guardar como PDF». La clase
`printing-report` hace que solo se imprima el documento.

## 3. Librerías

| Librería | Qué resuelve aquí |
| --- | --- |
| **Zod** | Que no llegue un pedido sin proveedor, sin líneas o con cantidades inválidas |
| **Prisma** (`$transaction` + SQL del consecutivo) | Que el número `PED-xxxx` no se repita aunque dos personas guarden a la vez, y que no se gaste si el pedido falla |

## 4. Cálculos y reglas

### Un producto, varios proveedores (`SupplierProduct`)

La relación es de **muchos a muchos**: un proveedor suministra muchos productos y un
producto puede comprarse a varios proveedores. Cada pareja es una fila de
`SupplierProduct` con su propio **costo acordado**:

```text
Coca Cola 250 ml   IMPERIAL     ₡1 000,00   principal
Coca Cola 250 ml   Distribuidora ₡  950,00
@@unique([supplierId, productId]) → la misma pareja no se repite
```

Uno solo es el **principal** (`isPreferred`): el que muestra Inventario y el que se
cambia al modificar el producto. Un pedido usa el costo acordado con el proveedor del
pedido, no el principal. Comparar costos entre proveedores es HU-39.

### Cambiar el proveedor principal (`planPrincipalCost`)

Dónde se hace cada cosa:

| Quiero… | Dónde |
|---|---|
| Crear un proveedor | Proveedores › «+ Nuevo proveedor» (o «+ Nuevo proveedor» en el producto) |
| Agregar un proveedor **secundario** a un producto | Proveedores › Editar › «Agregar producto que suministra», con lo que cobra él |
| Cambiar el **principal** | Inventario › Modificar › General › «Proveedor principal», o «Usar como principal» en Comparar costos |

Al guardar, el anterior **no se borra**: queda como secundario, con su costo. Elegir uno
que todavía no vendía el producto crea la relación (como principal, con el precio de
compra del producto).

Lo que cobra cada proveedor (`SupplierProduct.unitCost`) es un dato que cambia con cada
compra (HU-38) o desde Proveedores, y Comparar costos lo usa. Guardar un producto **nunca
lo pisa con un precio que nadie escribió**. La regla vive en el servidor
(`services/principal-cost.ts`), así vale también si alguien llama a la API sin pantalla:

| Al guardar… | Precio de compra del producto | Lo que cobra el principal |
|---|---|---|
| Se escribió otro precio de compra | El escrito | Pasa al escrito |
| Sin tocar el precio, otro principal que ya lo vende | Lo que cobra ese proveedor | No se toca |
| Sin tocar el precio, el mismo principal (o uno nuevo) | No cambia | No se toca (uno nuevo se crea con ese precio) |

```text
Antes: Arroz ₡980 · Distribuidora Central ₡980 (principal) · Comercial del Valle ₡950
«Usar como principal» en Comercial del Valle → Guardar cambios
Después: Arroz ₡950 · Comercial del Valle ₡950 (principal) · Distribuidora Central ₡980
```

En la pantalla, `ProductForm` pide lo que cobra cada proveedor (lo mismo que Comparar
costos) y, al elegir otro principal, pone su costo en «Precio de compra». El aviso lo
arma `describePrincipalChange` (`product-form.ts`) y sale **solo** si en ese momento el
elegido es distinto del principal guardado (volver al guardado lo quita, y al crear un
producto no hay aviso):

| El elegido cobra… | Aviso |
|---|---|
| Menos | Verde (`alert--success`): «baja de ₡980,00 a ₡950,00 (₡30,00 menos por unidad)» |
| Más | Amarillo (`alert--warning`): «sube … (₡30,50 más por unidad)». No es rojo: el rojo es para lo que impide guardar, y a veces conviene pagar más |
| Lo mismo, o todavía no lo vende | Gris (`hint muted`) |

Volver al principal guardado devuelve el precio guardado. Sin el permiso de compras el formulario funciona igual, sin
precargar el costo.

### Total del pedido (`calculateTotal` en el servidor, `calculateOrderTotal` en la pantalla)

```text
Línea       = cantidad × costo acordado      (en céntimos, sin decimales flotantes)
Café 500 g  = 12 × ₡1 800,00 = ₡21 600,00
Arroz 1 kg  = 20 × ₡600,00   = ₡12 000,00
Total       = ₡33 600,00
```

La pantalla calcula lo mismo para mostrar el total mientras se escribe, pero el que
se guarda es el del servidor.

### Lo que falta de cada línea (`pendingQuantity`)

`pendingQuantity = quantity − receivedQuantity` (nunca negativo). Ejemplo: se pidieron
10 arroces; llegan 6 con la factura F-100 → faltan 4; llegan 4 con la F-101 → falta 0
y el pedido queda «Recibido» con la fecha de la F-101. `receivedQuantity` cuenta al
**registrar** la entrega (llegó la mercadería); el **stock** sube al **cargarla**.

### Lotes de una entrega (`resolveReceiptLots` en el servidor, `lotsError` en la pantalla)

Los lotes de un producto suman exactamente lo que llegó. Ejemplo: llegan 10 leches en
dos lotes, L-1 (vence 01/12) con 6 y L-2 (vence 15/12) con 4 → se guardan los dos, cada
uno con su fecha. Un lote nuevo **nunca** cambia la fecha de los que ya había: el stock
total es la suma de todos los lotes (`ProductLot`). Un detergente que «No vence», sin lote
escrito, entra en el lote «F-120» (la factura) y sin fecha.

### Comparar costos (`rankSupplierCosts`)

Del costo más bajo al más alto (en céntimos, sin errores de coma flotante); si dos cuestan
lo mismo, por nombre. La diferencia es contra el más barato:

```text
Comercial del Valle ₡950,00 → Más barato
Distribuidora Central ₡980,00 → +₡30,00
Abarrotes La Unión ₡1 010,50 → +₡60,50
```

El servidor marca `cheapest` en todos los que tienen el costo más bajo; la pantalla
(`costBadge` en `cost-badge.ts`) dice si es uno solo, un empate o todos iguales:

```text
Uno solo abajo              → «Más barato»
Dos a ₡980 y uno a ₡1 010,50 → los dos «Más barato (empate)», el otro +₡30,50
Todos a ₡980                → todos «Precios iguales» (ninguno es «más barato»)
```

Una compra directa guarda su costo en `SupplierProduct.unitCost` (crea la relación si no
existía): así la comparación usa siempre el último costo de cada proveedor.

### Sugerencia de pedido (HU-23)

**Qué se sugiere:** productos activos con mínimo definido y `stock ≤ minStock`, la misma
regla de la alerta de stock bajo (HU-08). La compara la base (`lowStockWhere`): no se
recorre el catálogo. Un mínimo de 0 es «no definido» y nunca se sugiere, aunque el
producto esté agotado.

**A quién pedir (`chooseSupplier`)**, entre los proveedores **activos** del producto: el
principal; si no hay principal, el único que tenga; si tiene varios y ninguno es principal,
va a «Sin proveedor» (el sistema no adivina). Un principal desactivado no cuenta.

**Cuánto pedir (`suggestedQuantity`)**: hasta el stock máximo (HU-38) si está definido por
encima del mínimo; si no, hasta pasar el mínimo por una unidad (así deja de estar «Bajo»).
Nunca menos de 1.

```text
Arroz    stock 2, mín 10, máx 20 → 20 − 2      = 18
Café     stock 5, mín 5,  sin máx → (5 + 1) − 5 = 1
Azúcar   stock 0, mín 5,  sin máx → (5 + 1) − 0 = 6
Frijoles stock 3, mín 10, máx 8   → el máx no supera el mín: (10 + 1) − 3 = 8
```

**Total estimado** de un proveedor: suma de cantidad × costo acordado, en céntimos
(`calculateTotal` en el servidor con la cantidad sugerida; `calculateOrderTotal` en la
ventana con la cantidad escrita). Ejemplo: 18 × ₡700,00 + 3 × ₡1 000,50 = ₡15 601,50.
Una cantidad vacía no se pide y sale del total.

### Consecutivo del pedido (`nextDocumentNumber`)

Cada negocio tiene su propio contador por tipo de documento (ventas y pedidos van
por separado). Se toma dentro de la misma transacción: atómico y sin huecos.

## 5. Dónde buscar cuando algo falla

| Síntoma | Dónde mirar |
| --- | --- |
| «Hay productos que este proveedor no suministra» | El producto no está asociado al proveedor: pestaña Proveedores › Editar |
| El costo del pedido no es el esperado | `SupplierProduct.unitCost` del proveedor (no el costo del producto) |
| «Algún producto agregado no existe o está desactivado» | Se intentó agregar un producto desactivado: actívelo en Inventario o elija otro. Los que el proveedor ya tenía no dan este error |
| «No se puede quitar … es su proveedor principal» | `suppliers.service.ts`: primero cambie el proveedor principal en Inventario |
| El PDF imprime toda la pantalla | `PurchaseOrderDetail.tsx` (`printing-report`) y los estilos `@media print` |
| Un número de pedido se repite | `repositories/document-sequence.ts` |
| «El pedido cambió mientras se registraba la entrega» | Dos personas registraron a la vez: `receive()` en el repositorio; abrir el pedido de nuevo |
| «La mercadería no puede llegar antes de hacer el pedido» con la fecha de hoy | Se compara con el día del pedido en Costa Rica (`todayInBusinessZone`), no en UTC |
| La factura no se ve en la ventana | Solo PDF o imagen; el visor de PDF es el del navegador (`InvoicePreview.tsx`) |
| El stock no subió después de registrar una entrega | La carga quedó pendiente: «Ver pedido» › Entregas › «Cargar al inventario» |
| «Indique el lote y la fecha de vencimiento de …» | El producto vence: escriba lote y fecha, o márquelo «No vence» en Inventario › Editar |
| «Los lotes de … suman X, pero llegaron Y» | En «Partir en lotes» la suma debe ser igual a lo que llegó |
| Un producto agotado no aparece en la sugerencia de pedido | No tiene mínimo definido (0) o está desactivado: `lowStockWhere` en `repositories/low-stock.ts` |
| Un producto sale en «Sin proveedor» aunque tiene proveedores | Sus proveedores están inactivos, o tiene varios y ninguno es principal: elija el principal en Inventario (`chooseSupplier`) |
| La cantidad sugerida no es la esperada | Revise mínimo y máximo del producto: `suggestedQuantity` en `purchase-orders.service.ts` |

Pruebas: `backend/src/**/purchase-orders*.test.ts`,
`repositories/purchase-receipts.integration.test.ts` (stock, Kardex y doble carga en
PostgreSQL), `repositories/order-suggestions.integration.test.ts` (filtro de la sugerencia
y aislamiento entre negocios, HU-23), `suppliers*.test.ts`,
`e2e/tests/hu-23-sugerencia-pedido.spec.ts`, `e2e/tests/hu-38-recepcion-pedidos.spec.ts` y
`e2e/tests/pantallas-listas.spec.ts` (pestañas de Pedidos).
