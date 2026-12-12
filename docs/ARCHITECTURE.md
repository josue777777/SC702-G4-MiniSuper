# Arquitectura — SC702-G4-MiniSuper

Sistema de gestión para minisúper / abastecedor **Nuevo Amanecer**.
Curso **SC-702 — Diseño y Desarrollo de Sistemas**, **Grupo 4**.

Este documento describe **la base arquitectónica** del proyecto: cómo está organizado el
código, qué responsabilidad tiene cada capa y cómo se agrega una funcionalidad nueva.
Las historias de usuario (HU) se implementan **encima** de esta base.

---

## 1. Contexto y alcance

| Punto | Definición |
| --- | --- |
| Usuarios del sistema | **Cuatro roles fijos con jerarquía** (Administrador de la plataforma > Encargado, dueño del negocio > Cajero y Bodega) y un **límite de usuarios por nivel de cuenta**. Varios negocios, cada uno con sus datos aislados ([ADR 0002](adr/0002-usuarios-jerarquia-y-nivel-de-cuenta.md)) |
| Uso de IA | El sistema **NO** incluye asistentes de inteligencia artificial |
| Tipo de aplicación | Aplicación web cliente-servidor (SPA + API REST) |
| Historias de usuario | 30 HU (`HU-01` … `HU-30`) agrupadas en 3 módulos funcionales |

### Los 3 módulos funcionales

| Módulo | Dominio | Historias |
| --- | --- | --- |
| **Módulo 1** | Productos e inventario | HU-01 … HU-10 |
| **Módulo 2** | Acceso, ventas y clientes | HU-11 … HU-20 |
| **Módulo 3** | Proveedores, pedidos y reportes | HU-21 … HU-30 |

La arquitectura debe poder soportar los 3 módulos sin reorganizaciones: por eso el backend
trabaja por **capas** (routes → controllers → services → repositories) y el frontend por
**features**.

---

## 2. Vista general

```mermaid
flowchart TD
    A["React SPA<br/>(Vite + TypeScript)"] -->|"HTTP / JSON (REST)"| B["Express API<br/>(Node.js + TypeScript)"]
    B --> C["Routes"]
    C --> D["Controllers"]
    D --> E["Services"]
    E --> F["Repositories"]
    F --> G["Prisma ORM"]
    G --> H[("PostgreSQL")]
```

Regla central de la arquitectura: **cada capa solo conoce a la capa inmediatamente
inferior**. Un `controller` nunca llama a Prisma directamente; siempre pasa por `service` y
`repository`.

---

## 3. Frontend

* **Tecnología**: React + Vite + TypeScript (SPA).
* **Ruteo**: React Router con rutas declarativas (`BrowserRouter` + `Routes`) en
  `frontend/src/app/routes.tsx`. `/login` se renderiza fuera del layout; el resto
  de pantallas comparte `MainLayout` a través de `<Outlet />`.
* **Menú lateral** (`frontend/src/layouts/navigation.ts`): agrupado por cómo se mueve la
  mercadería — **Almacén** (Inventario, Kardex), **Entradas** (Pedidos a proveedor,
  Proveedores) y **Salidas** (Ventas, Clientes y fiados) — más Inicio y Reportes. En Almacén se
  manejan los *datos* del producto; las *cantidades* cambian por movimientos
  (`InventoryMovement`: ventas, recepciones, conteos y los ajustes de HU-02), y el Kardex
  (HU-31) los muestra con su saldo (`stockAfter`).
* **Panel principal** (`/`): «Lo urgente hoy», como mucho tres urgencias (vencidos, stock
  bajo, facturas sin cargar, pedidos por recibir) con su acción a la mano (en las listas de
  vencidos y de stock bajo, cada producto lleva a resolverlo: «− Egreso» en Movimientos o
  «Pedir» en la sugerencia de pedido, `features/inventory/alert-actions.ts`), y el resumen de
  ventas del día (HU-37). Se arma en el frontend con datos que ya expone la API
  (`features/dashboard/dashboard-urgencies.ts`) y se actualiza cada 15 s. El análisis
  (inventario valorizado, valor por categoría) está en Reportes. En todas las pantallas,
  `Ctrl + K` abre la barra de comandos (`features/command-bar/`).
* **Ventana de Inventario** (`/inventory`): lista general de productos con búsqueda (HU-05),
  filtro por categoría y vistas Activos / Desactivados / Todos. Un clic marca un producto y
  la barra inferior tiene las acciones de esa vista (Crear, Modificar y Desactivar en
  Activos; Activar y Borrar en Desactivados). Crear y modificar abren un modal con pestañas
  (General, Precios, Existencias, Etiquetas, Imagen); en Existencias también se definen el
  stock mínimo (HU-08) y la fecha de vencimiento (HU-09). Desde la barra superior se abren
  el conteo físico (HU-10) y «Imprimir reporte»: siempre de productos activos, por
  categoría o de todas (opcionalmente agrupado, con subtotales), con las secciones que se
  elijan (productos, vencimientos, stock bajo). El dueño escoge las columnas de productos,
  el orden y la orientación de la hoja (se recuerdan en el navegador); se imprime la vista
  previa. Las columnas se definen como datos en `features/products/inventory-report.ts`. Los
  modales usan `<dialog>` nativo (`components/Modal.tsx`).
* **Comunicación HTTP**: centralizada en `frontend/src/services/`. Ningún componente
  ejecuta `fetch` directamente.
* **URL del backend**: variable de entorno `VITE_API_URL`, leída una sola vez en
  `frontend/src/config/env.ts` (ver `frontend/.env.example`).

```
frontend/src/
├── app/          Arranque de la app: App.tsx (router) y routes.tsx (definición de rutas)
├── components/   Componentes de UI genéricos y reutilizables (sin lógica de negocio)
├── config/       Lectura tipada de variables de entorno (env.ts)
├── features/     Un folder por dominio (products, sales, suppliers...):
│                 componentes + hooks + estado propio de esa funcionalidad.
│                 Se llena al implementar las HU (ver src/features/README.md)
├── layouts/      Marcos visuales que envuelven páginas (MainLayout)
├── pages/        Una página por ruta. Componen features/components, sin lógica de negocio
├── services/     Único lugar con acceso HTTP (api-client.ts + *.service.ts)
├── styles/       Estilos globales (CSS plano)
├── types/        Tipos compartidos de TypeScript (contratos de la API)
└── main.tsx      Monta React en el DOM
```

### Flujo de datos en el frontend

```
Page → feature (hook/componente) → services/*.service.ts → services/api-client.ts → HTTP
```

Cuando se implemente un módulo se espera, por ejemplo:

```
features/products/            (implementado en HU-01 … HU-03)
├── ProductsSection.tsx  Sección del catálogo (búsqueda, filtro, tabla, formularios); se muestra en InventoryPage
├── ProductTable.tsx     Tabla del catálogo con acciones y confirmación de desactivación
├── ProductForm.tsx      Formulario de alta y de edición
├── use-products.ts      Hook: catálogo, opciones, avisos y acciones (crear/editar/desactivar)
├── product-form.ts      Conversión formulario ↔ API y validación de experiencia de usuario
└── money.ts             Formateo de importes para mostrarlos

services/products.service.ts  -> usa api-client.ts y devuelve datos tipados
types/products.ts             -> contratos del módulo (copia de backend/src/types/products.ts)
```

---

## 4. Backend

* **Tecnología**: Node.js + Express + TypeScript.
* **Prefijo de API**: `/api`.
* `app.ts` configura Express (middlewares, rutas, manejo de errores). En la nube
  (`SERVE_FRONTEND=true`) también entrega las pantallas compiladas en la misma dirección
  que la API (`middleware/frontend.middleware.ts`), para que la cookie de sesión
  `SameSite=Strict` funcione; con `TRUST_PROXY` lee la IP real detrás del proxy, que usa
  el límite de intentos de login. Pasos y variables: README, «Publicar en la nube».
* `server.ts` levanta el servidor HTTP (es el único que hace `listen`).

```
backend/src/
├── app.ts         Configura Express (helmet, cors, json, rutas, errores) y exporta la app
├── server.ts      Inicia el servidor HTTP usando app.ts y cierra conexiones al apagar
├── config/        Variables de entorno validadas (env.ts) y cliente Prisma (prisma.ts)
├── routes/        Define endpoints y los asocia a controllers (sin lógica)
├── controllers/   Reciben el request, usan validadores, llaman services y arman la response
├── services/      Lógica de negocio y coordinación de operaciones
├── repositories/  Acceso a datos. Únicos que usan Prisma para operaciones del dominio
├── validators/    Esquemas Zod de entrada por recurso (ver src/validators/README.md)
├── middleware/    Middlewares transversales: errores, 404, sesión y pantallas compiladas (nube)
├── testing/       Dobles de repositorio para las pruebas. NO se compila (tsconfig.build.json)
├── types/         Contratos del dominio por recurso (DTO y planes de escritura)
├── utils/         Utilidades puras y errores HTTP (HttpError)
└── generated/     Cliente Prisma generado (`prisma generate`). No se versiona
```

### Responsabilidades por capa (contrato del equipo)

| Capa | Sí hace | No hace |
| --- | --- | --- |
| `routes` | Declarar método + ruta y delegar al controller | Lógica, validaciones, acceso a datos |
| `controllers` | Leer `req` (params/query/body), llamar al service, elegir status code y forma de la respuesta | Reglas de negocio, consultas a Prisma |
| `services` | Reglas de negocio, coordinación, cálculos (totales, deudas, ganancias) | Hablar HTTP (`req`/`res`), Prisma directo |
| `repositories` | Consultas y escrituras con Prisma | Reglas de negocio, HTTP |
| `validators` | Validar/normalizar la entrada con Zod antes del controller | Reglas de negocio |
| `middleware` | Aspectos transversales: errores, 404, logging | Lógica de un módulo |

### Manejo de errores

* `utils/http-error.ts` expone `HttpError` (status code + mensaje + detalles opcionales)
  para errores esperados, con fábricas `badRequest`, `unauthorized`, `forbidden`,
  `notFound`, `conflict` y `externalService`.
* `middleware/error-handler.middleware.ts` centraliza **todas** las respuestas de error con
  una forma JSON estable (`details` solo se incluye cuando hay algo que mostrar):

```json
{
  "error": {
    "message": "Los datos enviados no son válidos.",
    "details": { "price": ["Debe ser mayor que 0"] }
  }
}
```

* El manejador distingue tres casos: `ZodError` → `400` con el detalle por campo;
  `HttpError` → el status code que trae el error; cualquier otro error → `500`, se
  registra completo en la consola del servidor y al cliente solo le llega un mensaje
  genérico (en desarrollo se añade `details` con la causa para depurar).
* Express 5 propaga automáticamente los rechazos de promesas `async` al manejador de
  errores; por eso los controllers pueden ser `async` sin envoltorios tipo `asyncHandler`.
* `middleware/not-found.middleware.ts` responde 404 en formato JSON para rutas inexistentes.
* `server.ts` además hace apagado ordenado: en `SIGINT`/`SIGTERM` deja de aceptar
  peticiones, cierra el pool de Prisma y termina el proceso (con corte forzado a los 10 s).

### Endpoints de infraestructura

| Método | Ruta | Descripción |
| --- | --- | --- |
| `GET` | `/api/health` | Estado del servicio: `{ "status": "ok" }`. No toca la base de datos |
| `GET` | `/api/health/database` | Verifica la conexión con PostgreSQL vía Prisma (`repository`) |

`/api/health/database` demuestra el flujo completo `route → controller → service →
repository → Prisma`. Responde `200` si la base responde y `503` si no.

### Acceso a la API y roles (HU-11 … HU-15)

Solo son públicos `/api/health` y `/api/auth` (login, sesión y cierre de sesión). No hay
registro público: el administrador inicial se crea con `npm run db:seed` y los demás
usuarios los crea el administrador en `/api/users`. **Todos los demás endpoints exigen,
en este orden** (`routes/index.ts`):

1. `sessionRequired`: rechaza con `403` los cambios pedidos desde otro origen (CSRF) y
   con `401` cualquier petición sin una cookie de sesión válida o de un usuario
   desactivado;
2. `requirePasswordChanged`: con una contraseña temporal responde `403` en todo menos
   `/api/profile`, donde se cambia;
3. `requirePermission(...)`: el permiso del rol para esa sección (consultar con `GET`,
   modificar con los demás métodos); si no lo tiene, `403`.

La matriz de roles y permisos vive en **un solo archivo**, `backend/src/auth/permissions.ts`.
La sesión envía al frontend el rol y sus permisos, que los usa solo para mostrar u ocultar
el menú y las pantallas (`<RequirePermission />` muestra «Acceso no permitido»): la
seguridad real es la del servidor. Agregar un módulo es agregar su permiso ahí, asignarlo a
los roles y montar su router con `requirePermission`. La sesión es una cookie
`HttpOnly` y `SameSite=Strict` con un token firmado. Cerrar sesión la invalida en el
servidor (`User.sessionVersion`); desactivar a un usuario, cambiarle el rol o restablecerle
la contraseña también incrementa esa versión y cierra sus sesiones abiertas. Todas las
respuestas de `/api` llevan `Cache-Control: no-store`.

En el frontend, `<RequireSession />` no muestra ninguna pantalla interna sin sesión y
cualquier `401` de la API lleva al login.

### Endpoints de productos (HU-01 … HU-03)

| Método | Ruta | Descripción |
| --- | --- | --- |
| `GET` | `/api/products` | Catálogo completo (activos e inactivos) para administrarlo. Con `?categoryId=<uuid>` y/o `?q=<texto>` (HU-05: fragmento del nombre o del código, sin distinguir mayúsculas) devuelve solo los **activos** que cumplen todos los filtros |
| `GET` | `/api/products/form-options` | Categorías y proveedores **activos** para los `<select>` del formulario |
| `POST` | `/api/products` | Registrar producto (HU-01). Responde `201` |
| `PATCH` | `/api/products/:id` | Editar producto (HU-02) |
| `PATCH` | `/api/products/:id/deactivate` | Baja lógica (HU-03): solo `isActive = false` |
| `PATCH` | `/api/products/:id/activate` | Volver a activar un producto desactivado (HU-03) |
| `DELETE` | `/api/products/:id` | Borrar para siempre (HU-03): solo un producto **desactivado** y sin ventas ni pedidos; si no, `409` con el motivo |
| `GET` | `/api/products/:id/image` | Imagen del producto (HU-01) para `<img src>`; `404` si no tiene |
| `PUT` | `/api/products/:id/image` | Subir o reemplazar la imagen. El cuerpo son los bytes y `Content-Type` su tipo |
| `DELETE` | `/api/products/:id/image` | Quitar la imagen |

Convenciones de este módulo, decididas al implementarlo:

* **El recurso viaja dentro de `data`**: `{ "data": … }`. Así agregar metadatos más
  adelante (por ejemplo un total en la búsqueda de HU-05) no rompe a los clientes que ya
  existen. `/api/health` queda como está: es un sondeo de infraestructura, no un recurso.
* **El dinero es cadena** (`"1500.00"`), nunca `number`: en la base es `Decimal(12, 2)` y
  `number` no lo representa con exactitud. El validador normaliza lo que llegue a esa forma.
* **`PATCH` recibe el cuerpo completo** (los siete campos de HU-01). HU-02 permite modificar
  todos los campos del producto y, con campos parciales, "no cambiar el stock" y "dejar el
  stock en cero" serían indistinguibles.
* **Desactivar y activar son idempotentes** (HU-03): si el producto ya estaba en ese
  estado se devuelve tal cual, sin escribir de nuevo.
* **El proveedor del formulario es el principal del producto**: se guarda en
  `SupplierProduct` con `isPreferred = true` y `unitCost = costo`. La edición libera a los
  demás proveedores antes de marcar el nuevo, de modo que nunca hay dos preferidos.
* **Los movimientos de inventario los decide el service y los escribe el repository** en la
  misma transacción: `ENTRY` con `reason = "Stock inicial"` al crear con stock > 0, y
  `ADJUSTMENT` con `reason = "Ajuste desde edición de producto"` al cambiar el stock a mano.
* **Borrar es distinto de desactivar** (HU-03 pide no perder el historial de ventas): solo
  se borra un producto ya desactivado, y nunca si aparece en ventas o pedidos (`409`; se
  queda desactivado). Si no, se borra junto con sus movimientos de stock en una
  transacción; sus relaciones con proveedores se borran solas (`Cascade`). Como toda la
  API, exige sesión y el permiso de inventario del rol (HU-11).
* **Imagen del producto (HU-01)**: se guarda en la base (`imageData`, `bytea`) para no
  depender de una carpeta del servidor; el listado solo trae `imageUrl`, nunca los bytes. Solo
  PNG, JPG o WEBP de hasta 2 MB (`413` si se pasa). Sin SVG, porque puede llevar código
  (XSS). El service además revisa la **firma** del archivo (sus primeros bytes): la cabecera
  `Content-Type` la escribe el cliente y no basta. `imageUrl` lleva `?v=<fecha>` para que el
  navegador pueda guardar la imagen en caché sin mostrar una vieja, y solo esa respuesta
  permite que otro origen la use (`Cross-Origin-Resource-Policy: cross-origin`), porque
  `helmet()` lo bloquea por defecto y el frontend vive en otro puerto.
* **`updatedAt`/historial de ventas intactos**: editar un producto nunca escribe en
  `SaleItem`, cuyos `unitPrice` y `unitCost` son la foto del momento de la venta.

### Endpoints de inventario (HU-08, HU-09, HU-10)

| Método | Ruta | Descripción |
| --- | --- | --- |
| `GET` | `/api/inventory/counts` | Historial de conteos físicos, del más reciente al más antiguo |
| `POST` | `/api/inventory/counts` | Registrar conteo físico (HU-10). Responde `201` |
| `GET` | `/api/inventory/low-stock` | Alertas de stock bajo, calculadas al consultar (HU-08) |
| `GET` | `/api/inventory/products` | Mínimo de stock y fecha de vencimiento de los productos activos |
| `PATCH` | `/api/inventory/products/:id/min-stock` | Definir el mínimo de stock; `0` = sin mínimo (HU-08) |
| `PATCH` | `/api/inventory/products/:id/expiration-date` | Guardar o quitar (`null`) la fecha de vencimiento (HU-09) |
| `GET` | `/api/inventory/expirations` | Vencidos y próximos a vencer, del más urgente al menos (HU-09); una fila por lote, con su `lotId` |

Convenciones de este módulo, decididas al implementarlo:

* **Un conteo es un `InventoryMovement`**: tipo `ADJUSTMENT` con `reason = "Conteo físico"`,
  `stockBefore` = stock del sistema y `stockAfter` = cantidad contada. No hay tabla propia.
  La API lo publica como `systemStock`, `countedQuantity` y `difference` (contado − sistema).
* **Se guarda aunque la diferencia sea 0** (`quantity = 0`), para que el historial muestre
  que el producto se contó y estaba correcto.
* **El stock y el movimiento se escriben en una sola transacción.**
* **Solo lectura una vez confirmado**: no existen rutas de edición ni de borrado.
* **El historial filtra por motivo**, porque los ajustes desde la edición de producto (HU-02)
  también son `ADJUSTMENT` y no son conteos.
* **Mínimo y vencimiento se administran desde inventario**, con rutas propias, sin cambiar
  el formulario ni el contrato de productos. Ninguno de los dos cambia el stock, así que no
  generan `InventoryMovement`.
* **Alerta de stock bajo** = producto activo con `minStock > 0` y `stock <= minStock`. Se
  calcula al consultar (decisión 7): desaparece sola al reponer. El panel la vuelve a pedir
  cada 15 s y al volver a la pestaña, para cumplir "sin recargar manualmente".
* **Vencimientos como día, no como instante**: la API usa `YYYY-MM-DD` y "hoy" se calcula en
  la zona `America/Costa_Rica` (`utils/dates.ts`). Una fecha nueva o cambiada debe ser
  posterior a hoy; vencido si ya pasó y "próximo a vencer" si faltan menos de 15 días. El
  reporte de HU-09 se imprime (o guarda como PDF) desde el navegador; el reporte exportable
  de inventario es HU-27.

### Endpoints de proveedores (HU-21)

| Método | Ruta | Descripción |
| --- | --- | --- |
| `GET` | `/api/suppliers` | Proveedores con los productos que suministran y su costo |
| `POST` | `/api/suppliers` | Registrar proveedor con sus productos. Responde `201` |
| `PATCH` | `/api/suppliers/:id` | Editar proveedor y su lista de productos (cuerpo completo) |

* **Obligatorios**: el nombre (único, sin distinguir mayúsculas) y al menos un dato de contacto
  (teléfono o correo). La lista de productos puede ir vacía: la ventana de registro solo pide
  los datos de contacto (el producto se liga a su proveedor principal desde Inventario) y la de
  edición agrega los productos que el proveedor también vende, cada uno activo y con su
  `unitCost`.
* **Las relaciones nuevas nunca son principales** (`isPreferred = false`): el proveedor
  principal de un producto se elige en el formulario de productos (HU-01, HU-02), que es el
  que garantiza que haya uno solo.
* **No se puede quitar desde proveedores un producto del que el proveedor es principal**
  (`409`): dejaría al producto sin proveedor principal.
* **Sin baja de proveedores**: HU-21 no la pide.

### Endpoints de pedidos a proveedor (HU-22, HU-23, HU-24)

| Método | Ruta | Descripción |
| --- | --- | --- |
| `GET` | `/api/purchase-orders/suggestions` | Sugerencia de pedido (HU-23): productos activos con `stock ≤ minStock` (mínimo definido), un grupo por proveedor (`supplierId`, `supplierName`, `items[]`, `estimatedTotal`) y «Sin proveedor» al final con `supplierId: null`. Cada producto trae `suggestedQuantity` y `unitCost`. `[]` si no hay nada que pedir |
| `POST` | `/api/purchase-orders` | Registrar un pedido (`supplierId`, `notes`, `items[]` con `productId` y `quantity`). Responde `201` con el detalle |
| `GET` | `/api/purchase-orders?supplierId=` | Historial, del más reciente al más antiguo; `supplierId` es opcional. Cada fila trae fecha, proveedor, nombres de los productos y total |
| `GET` | `/api/purchase-orders/:id` | Detalle completo: contacto del proveedor, notas y líneas con costo y subtotal. `404` si no existe |

* **El costo lo pone el backend**: cada línea toma el `unitCost` que el proveedor tiene en
  `SupplierProduct` (HU-21); el frontend solo envía cantidades. El total se suma en céntimos.
* **Se rechaza (`400`)** un pedido sin productos, con productos repetidos, con cantidades que no
  son enteros entre 1 y 1 000 000, a un proveedor inactivo o con un producto que ese proveedor
  no suministra.
* **Todo pedido nace `PENDING`**. Marcarlo como recibido, sumar el stock y crear los lotes es
  HU-38 (Sprint 3).
* **El PDF (HU-24) lo genera el navegador**: el detalle del pedido es un área imprimible y el
  botón «Imprimir / Guardar PDF» abre el diálogo de impresión, que permite imprimir o guardar
  como PDF. Es instantáneo y no agrega dependencias. Es el documento que se entrega al
  proveedor: trae la cantidad solicitada, una columna «Cant. recibida» en blanco y espacio
  para nombre, fecha y firma de quien recibe.
* **Número consecutivo** (`PurchaseOrder.number`, autoincremental y único): se muestra como
  `PED-0007` en el historial y en el papel. Es el número que se usará para buscar el pedido
  al registrar la entrada de la mercadería (HU-38). La migración numeró los pedidos que ya
  existían por fecha de creación.
* **El pedido no mueve stock**: es una intención de compra. La mercadería que realmente
  llega se registra como entrada (con o sin pedido) en el Kardex, y entonces el pedido pasa a
  recibido (HU-38, Sprint 3).

---

## 5. Base de datos y Prisma

* **Motor**: PostgreSQL.
* **ORM**: Prisma (`backend/prisma/schema.prisma`).
* **Cliente Prisma**: instanciado una sola vez en `backend/src/config/prisma.ts`.
* Los `services` **no** importan Prisma: solo los `repositories`.

### Decisiones de modelado

1. **Dinero con `Decimal`** (`Decimal(12, 2)`). Nunca `Float`: evita errores de redondeo en
   precios, costos, totales y pagos.
2. **Identificadores `UUID`** (`String @id @default(uuid())`) en todas las entidades.
3. **Baja lógica, no borrado físico**, en productos, categorías, clientes y proveedores
   (`isActive`). El historial de ventas no debe perder información (HU-03).
4. **`SupplierProduct`** (tabla intermedia) guarda `unitCost` por proveedor: un producto
   puede comprarse a varios proveedores y el costo se compara entre ellos.
5. **`SaleItem` guarda `unitPrice` y `unitCost` como "foto" del momento de la venta**, para
   que el reporte de ganancias (HU-29) no dependa del costo actual del producto.
6. **El stock vive en `Product.stock`** (permite comparar contra `minStock` sin agregaciones)
   y **todo cambio de stock debe generar un `InventoryMovement`** (`stockBefore`/`stockAfter`)
   para dejar historial auditable (HU-10, HU-16).
7. **Las alertas no se almacenan**: son derivables del dominio (`stock <= minStock`,
   vencimiento cercano, deuda > 0). Guardarlas duplicaría estado y podría desincronizarse.
8. **La deuda de un cliente (fiado) no se guarda como saldo**: se **deriva** de las `Sale`
   con `paymentMethod = CREDIT` menos los `CreditPayment` de ese cliente. Así HU-18 ("se
   acumula la deuda") y HU-19 ("la deuda se actualiza o se marca como saldada") se cumplen
   manteniendo un historial de movimientos en lugar de un número que puede descuadrar.
9. **Roles fijos, no configurables** (`User.role`: `ADMIN`, `ENCARGADO`, `CAJERO`,
   `BODEGA`): cubren el negocio sin una pantalla de permisos que mantener. Los permisos
   de cada rol están en código (`auth/permissions.ts`), no en tablas.
10. **Sin columna `createdBy`/autor en ventas, movimientos ni pedidos** todavía: ninguna
    historia pide saber quién registró cada operación. Ahora que hay varios usuarios es
    la extensión natural (una migración que no rompe lo existente) si el negocio lo pide.
11. **Sin folios correlativos** (`invoiceNumber`, `orderNumber`): ninguna historia los
    pide. El ticket de caja y el PDF del pedido (HU-24) pueden usar el `id` y la fecha;
    si el dueño los pide, se añade un correlativo anual con su propia migración.
12. **Sin campos de descuento ni de anulación de ventas**: HU-17 solo pide elegir
    efectivo o tarjeta, y las 30 historias no contemplan borrar una venta. Modelarlos
    ahora sería inventar requisitos.
13. **`PurchaseOrderStatus` solo tiene `PENDING` y `RECEIVED`**: los estados de un enum
    también son requisitos. `receivedQuantity` en `PurchaseOrderItem` permite, en cambio,
    recepciones parciales sin crear una entidad extra (HU-22 habla de "entregas").

```mermaid
erDiagram
    Category ||--o{ Product : clasifica
    Product ||--o{ SupplierProduct : "se compra a"
    Supplier ||--o{ SupplierProduct : suministra
    Product ||--o{ InventoryMovement : genera
    Product ||--o{ SaleItem : "vendido en"
    Product ||--o{ PurchaseOrderItem : "pedido en"
    Customer ||--o{ Sale : compra
    Customer ||--o{ CreditPayment : abona
    Sale ||--|{ SaleItem : contiene
    Sale ||--o{ CreditPayment : "se abona a"
    Supplier ||--o{ PurchaseOrder : recibe
    PurchaseOrder ||--|{ PurchaseOrderItem : contiene
    Sale ||--o{ InventoryMovement : origina
    PurchaseOrder ||--o{ InventoryMovement : origina
```

`User` aparece sin relaciones en el diagrama a propósito: son las cuentas de acceso con su
rol (HU-11 … HU-15) y, por ahora, ninguna transacción guarda su autor (decisión 10).

**Multi-negocio (ADR 0002).** El diagrama muestra UN negocio. Las tablas raíz (`Category`,
`Product`, `Customer`, `Sale`, `Supplier`, `PurchaseOrder` y `User`) además pertenecen a
un `Business` por su columna `businessId`; las hijas heredan el negocio de su padre. Las
claves foráneas compuestas (por ejemplo `Product(categoryId, businessId)` →
`Category(id, businessId)`) impiden en la base mezclar filas de dos negocios, y cada
repositorio se construye con el negocio de la sesión y filtra todo por él.

### Modelo de dominio y su origen en las HU

| Entidad | Para qué existe (HU relacionadas) |
| --- | --- |
| `User` | Usuarios con rol, estado (activo/inactivo) y contraseña temporal: login, perfil, restablecimiento (HU-11 … HU-15) |
| `Business` | Cada negocio: nombre, cédula, teléfono, correo, dirección, mensaje del comprobante, logo (los cambia su Encargado), nivel de cuenta `extraUsers` y estado activo/suspendido (los cambia la plataforma) |
| `PlatformSettings` | Una sola fila: nombre del sistema (solo el Administrador) |
| `PlanRequest` | Solicitudes de más usuarios de un Encargado y la respuesta del Administrador |
| `UserPreferences` | Apariencia de cada usuario (color y tamaño de letra), aparte de `User` para no mezclarla con los datos de acceso |
| `Category` | Categorizar y filtrar inventario (HU-04) |
| `Product` | Código, código de barras, precios, costo, stock, stock mínimo y vencimiento (HU-01 … HU-09) |
| `InventoryMovement` | Historial auditable de entradas, salidas y ajustes (HU-10, HU-16) |
| `Supplier` / `SupplierProduct` | Proveedores, productos que suministran y su costo (HU-01, HU-21) |
| `Customer` | Clientes y sus fiados (HU-18, HU-19, HU-30) |
| `Sale` / `SaleItem` | Ventas con varios ítems, método de pago y ganancia histórica (HU-16 … HU-20, HU-28, HU-29) |
| `CreditPayment` | Abonos a fiados (HU-19, HU-30) |
| `PurchaseOrder` / `PurchaseOrderItem` | Pedidos a proveedores e historial de compras (HU-22 … HU-24) |

---

## 6. Flujo HTTP / JSON de una petición

```mermaid
sequenceDiagram
    participant UI as React (SPA)
    participant R as routes
    participant C as controller
    participant S as service
    participant P as repository
    participant DB as PostgreSQL (Prisma)

    UI->>R: GET /api/health/database
    R->>C: handler de la ruta
    C->>S: ejecuta el caso de uso
    S->>P: solicita datos
    P->>DB: consulta ORM
    DB-->>P: resultado
    P-->>S: datos
    S-->>C: resultado del caso de uso
    C-->>UI: HTTP 200 + JSON
```

---

## 7. Variables de entorno

Tres archivos `.env` con propósitos distintos. Todos tienen su `.env.example`
versionado; ninguno se sube a Git.

| Archivo | Lo lee | Variables |
| --- | --- | --- |
| `.env` (raíz) | `docker-compose.yml` | `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `POSTGRES_PORT` |
| `backend/.env` | `backend/prisma7.config.ts` (CLI de Prisma) y `backend/src/config/env.ts` (API) | `PORT`, `NODE_ENV`, `CORS_ORIGIN`, `DATABASE_URL` |
| `frontend/.env` | Vite a través de `frontend/src/config/env.ts` | `VITE_API_URL` |

Puntos que conviene tener claros:

* **Prisma 7 no carga `.env` automáticamente.** Lo hace `prisma7.config.ts` con
  `import 'dotenv/config'`, y el propio backend lo hace en `src/config/env.ts`.
  Ese archivo es, además, el nuevo nombre del archivo de configuración de Prisma
  (`prisma.config.ts` sigue funcionando como nombre legado).
* **La cadena de conexión está en dos lugares y debe coincidir**: `prisma7.config.ts`
  (para la CLI: migraciones, Studio) y `src/config/prisma.ts` (para la aplicación,
  a través del adaptador `@prisma/adapter-pg`). En `schema.prisma` ya no va.
* `env.ts` valida con Zod en el arranque: si falta `DATABASE_URL`, el servidor no
  arranca y dice exactamente qué variable falta.
* Las variables del frontend solo son públicas si empiezan con `VITE_`. Nunca poner
  secretos ahí: se compilan dentro del bundle.

---

## 8. Cómo agregar una característica (receta para cualquier HU)

Se usa `HU-01 — registrar producto` como ejemplo; el resto es idéntico.

1. **Modelo de datos.** Añadir/ajustar entidades en `backend/prisma/schema.prisma` y
   generar la migración: `npm run db:migrate`. En Prisma 7 `migrate dev` **ya no** genera
   el cliente, así que el script ejecuta también `prisma generate`.
2. **Validador.** `backend/src/validators/products.validator.ts` con un esquema Zod por
   operación (`createProductSchema`, `updateProductSchema`) y el parámetro `:id`. El tipo
   de la entrada se deriva del esquema para que no existan dos listas de campos.
3. **Contratos.** `backend/src/types/<recurso>.ts`: DTO que publica la API y "planes" de
   escritura que el service encarga al repository.
4. **Repository.** `backend/src/repositories/products.repository.ts`: únicas funciones
   que hablan con `prisma`. Reciben y devuelven datos del dominio (nunca `req`/`res`) y
   normalizan el dinero a cadena. Sin miembros privados, para poder sustituirlo por un
   doble en las pruebas.
5. **Service.** `backend/src/services/products.service.ts`: reglas de negocio
   (código duplicado → `HttpError.conflict`, desactivación idempotente, qué movimiento de
   inventario corresponde). Lanza errores, no escribe JSON, y no importa Prisma.
6. **Controller.** `backend/src/controllers/products.controller.ts`: valida con el
   esquema, llama al service, elige el status code (`201` al crear) y envuelve en `data`.
7. **Routes.** `backend/src/routes/products.routes.ts` con una fábrica
   `createProductsRouter(repository)` y una línea en `backend/src/routes/index.ts`:
   `apiRouter.use('/products', ...sessionRequired, productsRouter)` (sin
   `sessionRequired` el endpoint quedaría público).
8. **Servicio HTTP del frontend.** `frontend/src/services/products.service.ts` usando
   `api-client.ts`, con los contratos en `frontend/src/types/`.
9. **Feature y página.** Componentes en `frontend/src/features/products/`, y
   `ProductsPage` compone la feature. (Mientras una historia no estaba lista, su
   pantalla mostraba un aviso «Pendiente de implementar»; con las 40 historias
   terminadas, ese aviso se quitó del sistema.)
   (Más tarde el catálogo pasó a `features/products/ProductsSection.tsx`, que se
   muestra dentro de `InventoryPage`; `/products` redirige a `/inventory`.)
10. **Pruebas.** Cuatro niveles:
    * validador (`src/validators/*.test.ts`): qué entra y qué se rechaza;
    * service con un doble de repositorio de `src/testing/`: reglas de negocio;
    * rutas con `supertest` sobre `createProductsRouter(doble)`: status codes y forma del
      JSON, incluidos los errores;
    * integración con PostgreSQL real (`*.integration.test.ts`, solo con una base
      terminada en `_test`) y E2E con Playwright (`e2e/tests/`), una prueba por
      criterio de la historia.
11. **Documentación.** Actualizar esta arquitectura si la HU introduce una decisión
    nueva, y el checklist de la historia en el tablero del sprint.

**Regla de oro:** si una línea de código no la pide una historia de usuario, no se
escribe. Ante una duda de modelado, la respuesta está en el checklist de la HU.

---

## 9. Convenciones del equipo

**Código**

* TypeScript estricto en los dos workspaces. `npm run typecheck` no puede fallar.
* **ESM en el backend** (`"type": "module"` con `module: NodeNext`): los imports
  relativos propios llevan extensión `.js` (`import { prisma } from '../config/prisma.js'`),
  porque es el archivo que existirá después de compilar. En el frontend no se pone
  extensión (`moduleResolution: bundler`).
* El código generado por Prisma vive en `backend/src/generated/prisma` y **no se edita
  ni se versiona**.
* Prettier manda sobre el formato (`npm run format`); ESLint busca errores, no estilo.
* Nombres: `recurso.routes.ts`, `recurso.controller.ts`, `recurso.service.ts`,
  `recurso.repository.ts`, `recurso.validator.ts`. En el frontend,
  `RecursoPage.tsx` y `features/recurso/`.
* Comentarios y mensajes al usuario en español; identificadores en inglés.

**Datos y dinero**

* Todo importe es `Decimal(12, 2)`. En JSON viaja como **cadena** (`"1500.00"`) y la
  validación lo normaliza a esa forma; en pantalla se formatea con
  `frontend/src/features/products/money.ts`.
* Un cambio de stock siempre escribe su `InventoryMovement` en la misma transacción.
* Bajas lógicas (`isActive`) en lugar de `DELETE`.
* Un recurso que publica la API va dentro de `{ "data": … }`; los errores, siempre con la
  forma `{ "error": { "message", "details"? } }`.

**Pruebas**

* Las pruebas unitarias y de rutas no necesitan PostgreSQL: el service se prueba con el
  doble de repositorio de `backend/src/testing/` (que no se compila) y las rutas, con
  `supertest` sobre `createProductsRouter(doble)`.
* Las consultas que dependen de la base se prueban contra PostgreSQL real
  (`*.integration.test.ts`), y lo que ve el usuario, con Playwright (`e2e/tests/`).

**Flujo de trabajo**

* Las reglas completas están en [`CONTRIBUTING.md`](../CONTRIBUTING.md): rama desde
  `develop`, PR hacia `develop`, y `develop` pasa a `main` con el CI en verde.
* La descripción del PR dice qué historia toca y cómo se probó.
* Las migraciones se generan, nunca se escriben a mano, y se revisan en el PR.

---

## 10. Fuera de alcance (decidido, no pendiente)

| No se hace | Por qué |
| --- | --- |
| Roles configurables (crear roles o editar permisos desde la pantalla) | Los cuatro roles fijos cubren el negocio; cambiarlos es editar `auth/permissions.ts` |
| Registro público de cuentas | Los usuarios los crea el administrador |
| Módulo contable o facturación fiscal | No aparece en las 30 historias |
| Integración con pasarelas de pago | HU-17 solo registra el método de pago usado en caja |
| Multi-sucursal (varias tiendas de un mismo negocio) | Cada negocio es independiente; las sucursales no aparecen en las historias |
| Funcionalidad IA (recomendaciones predictivas, chatbots) | Fuera del alcance del proyecto; HU-23 es una regla simple sobre `stock` y `minStock` |
| Aplicación móvil nativa | La SPA es responsiva; no hay requisitos de app nativa |
| Sincronización offline | Requiere el servidor para operar |

Si una necesidad real aparece después, se discute, se escribe una historia nueva y se
extiende la arquitectura — no se cuela en el código actual.

---

## 11. Estado y deuda técnica

El estado de cada historia vive en el tablero del proyecto (issues de GitHub), no en
este documento: así no queda desactualizado.

**Deuda técnica conocida**

* Tipos de la API declarados a mano en `frontend/src/types/`. Si duplicarlos empieza a
  molestar, la salida es un workspace `shared/` o generar tipos desde los esquemas Zod
  del backend.
* `npm run db:seed` solo crea el administrador inicial; no hay datos de ejemplo para
  desarrollo.

**Orden pendiente (hacer cuando no haya ramas abiertas que toquen esos archivos)**

* Ayudantes compartidos dentro de un módulo: `features/products/money.ts` (lo usan unos
  20 archivos de otros módulos) y los formatos de fecha de
  `features/inventory/inventory-count.ts`. Van a una carpeta común
  (`frontend/src/utils/`), los dos juntos.
* El backend está organizado por capas (`controllers/`, `services/`,
  `repositories/`…): cada módulo queda repartido en seis carpetas. Pasarlo a módulos por
  funcionalidad (`modules/products/products.routes.ts`, `.controller.ts`,
  `.service.ts`…) es un solo PR mecánico con `git mv`, acordado con el equipo para que
  nadie tenga ramas abiertas. `schema.prisma` sigue siendo uno solo.

## 12. Reportes comerciales (HU-28, HU-29, HU-30)

API: `GET /api/reports/commercial/{sales|profits|top-products|customer-debts}` y su
`/export` (Excel), más `/options` (categorías del filtro). Permiso `reports.sales`
(solo Encargado); el negocio sale **siempre** de la sesión y un `businessId` enviado en
la consulta se rechaza (400). Los reportes de inventario (HU-25 a HU-27) usan otro
permiso y no cuelgan de esta ruta. Pantalla: Reportes, con las pestañas Ventas,
Ganancias, Más vendidos y Deudas de clientes.

Pantalla y Excel salen del mismo `ReportResult`. La pantalla recibe el resumen
(totales y gráficos, sin filas) y pide el detalle de a una página con
`GET …/:kind/rows?page=`; el PDF y el Excel llevan todas las filas, con los filtros ya
aplicados al reporte mostrado (ver [PANTALLAS.md](PANTALLAS.md), reglas 9 y 10).

**Reglas de cálculo**

* Período en hora de Costa Rica, ambos días incluidos (`businessDayRange`); máximo 366 días.
* Importes con `SaleItem.unitPrice` / `unitCost` (históricos), en céntimos exactos.
* Ventas `VOID` fuera. Devoluciones: unidades netas = vendidas − devueltas; una venta
  pertenece al período en que se hizo aunque se devuelva después. Una venta con varios
  productos cuenta como una transacción; si todo se devolvió, no cuenta.
* Deudas: mismo saldo que `CustomersService` (`Sale.total` ya descuenta devoluciones y
  anulaciones, menos todos los abonos). Nunca se guarda un saldo.

**Límites conocidos (visibles también en la pantalla y en el Excel)**

1. **Categoría, código y nombre son los actuales del producto.** `SaleItem` no guarda un
   snapshot; no se inventó uno retroactivo. Si un producto cambia de categoría, sus
   ventas antiguas se mueven con él.
2. **Ganancias y fiados (HU-19).** Un fiado solo cuenta como cobrado si abonos aplicados a
   *esa venta y su cliente* (`CreditPayment.saleId`) cubren su total efectivo
   (`isCreditSaleCollected`). Los fiados sin pagar o con pago PARCIAL se excluyen y se
   informan: un pago parcial no dice qué productos cubrió y no se reparte su ganancia por
   estimación. El período es el de la venta, no el del cobro: el reporte NO es el total
   cobrado en el período.
3. **Costo desconocido vs. cero.** El esquema no los distingue; un costo 0 se toma como
   válido y no se puede detectar un costo faltante. Resolverlo exigiría un costo
   anulable en `SaleItem` (cambio de esquema, no hecho aquí).
4. **Deudas por fiado.** El pendiente de cada fiado descuenta los abonos aplicados a esa
   venta (HU-19 los reparte FIFO). Los abonos anteriores a HU-19, sin venta, aparecen en
   una línea «Abonos sin venta asignada» para que el saldo acumulado cuadre siempre con
   el saldo real del cliente; no se reasignan.

---

## 13. Historial de ventas del día (HU-20)

API: `GET /api/sales/daily-history?date=&paymentMethod=&page=&pageSize=` (permiso
`sales`: Encargado y Cajero). Sin `date`, el día es hoy en Costa Rica; `pageSize` va de
1 a 100 (50 por defecto). Responde `{ date, page, pageSize, matchingCount, sales, day }`,
con `day = { saleCount, originalTotal, total }`; una página fuera del resultado trae
`sales: []` y conserva los totales del día.

**Reglas de cálculo**

* **Original de una venta:** suma de `SaleItem.unitPrice × quantity`, con el precio
  histórico y las cantidades originalmente vendidas.
* **Efectivo de una venta:** `Sale.total`, que HU-35 mantiene al descontar devoluciones
  y anulaciones. Una venta anulada o devuelta por completo vale cero.
* **Acumulado efectivo del día:** suma de `Sale.total` de todas las ventas del día.
  Incluye fiados: mide ventas después de ajustes, **no** ingresos cobrados ni ganancias.
* Los totales del día incluyen todos los métodos de pago y estados, sin importar la
  página ni el filtro; el conteo de coincidencias sí aplica el método elegido.
* Se toma la **fecha de la venta**, no la del ajuste: una devolución posterior cambia el
  efectivo del día original. No es un reporte de caja por fecha de devolución.
* El día va de `00:00` a `00:00` del siguiente en Costa Rica (`06:00Z` a `06:00Z`). Filas,
  conteo y totales se leen en una transacción `RepeatableRead`, en céntimos exactos.

---

## 14. Abonos y liquidación de fiados (HU-19)

API (permiso `customers`: Encargado y Cajero; Bodega y la plataforma no):
`GET /api/customers/:id/credit` (deuda y fiados), `GET /api/customers/:id/payments`
(historial, paginado: `?page=&pageSize=`, 4 por página por defecto y 50 como máximo; una
operación repartida entre varios fiados cuenta como UN abono) y `POST /api/customers/:id/payments`
(registrar un abono). Pantalla: en Clientes, cada fila lleva «Registrar abono» (el pago, directo)
y «Ver cuenta» (una ventana con los fiados y el historial, de 4 en 4; desde ahí también se
registra el abono). El negocio y el usuario salen de la sesión.

**Modelo.** El saldo sigue DERIVÁNDOSE (`Σ importe efectivo de ventas CREDIT − Σ abonos`);
no hay columna de saldo. `CreditPayment` ya tenía `saleId`: cada abono nuevo lo lleva.
Una migración aditiva agrega `CreditPaymentOperation` (una fila por abono tal como lo hizo
la persona: monto, fecha, nota, quién, llave de idempotencia y huella de lo pedido) y
`CreditPayment.operationId` (nulo en los abonos anteriores). Un abono que se reparte
entre varias ventas son varias filas de `CreditPayment` de UNA misma operación.

**Reglas** (`services/credit.ts`, puras y probadas):

* Reparto FIFO por fecha de venta, número y, al final, id; o a un fiado elegido.
* Nunca se acepta más de lo adeudado (no hay saldos a favor): se rechaza con la diferencia.
  La pantalla lo advierte ANTES de confirmar y ofrece ajustar el monto.
* Sin deuda no se abona; un fiado saldado no recibe más abonos; la fecha no puede ser futura
  ni anterior al fiado que se salda.

**Atomicidad.** `CreditRepository.recordPayment` corre en UNA transacción: bloquea la fila del
cliente y sus ventas a crédito (`FOR UPDATE`), vuelve a leer ventas y abonos con los bloqueos,
valida y reparte con el estado real, y guarda operación y filas o nada. Dos abonos
simultáneos de ₡8 000 sobre ₡10 000: solo uno se confirma. La llave de idempotencia es única
por negocio: la misma llave con los mismos datos devuelve la operación guardada (200); con otros
datos, 409.

**Devoluciones y anulaciones (HU-35).** `SalesRepository.adjustSale` bloquea al cliente y luego
la venta (mismo orden que el abono). Si un fiado con abonos quedaría con más abonado que su nuevo
importe —o el cliente con más abonado que lo fiado—, se rechaza con 409 y NO se escribe nada: no
existe devolución de dinero ni saldo a favor. Devolver ₡3 000 de un fiado de ₡10 000 con ₡6 000
abonados sí es posible (quedan ₡1 000); con ₡9 000 abonados no.

**Abonos anteriores a HU-19 (`saleId` nulo).** Se conservan, bajan el saldo y se muestran como
«sin fiado asignado»; nunca se atribuyen a una venta.

**Límite conocido.** HU-19 no resuelve la distinción entre costo desconocido y costo cero de HU-29.
