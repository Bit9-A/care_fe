## Módulo: M3 Farmacia e inventario · Revisor: Equipo SPNS (Sistema Público Nacional de Salud) / EGM (Elephant-Goldfish Model) · Fecha: 2026-11-29

### Funciona hoy

El modelo de inventario de CARE **ya implementa lotes, fechas de vencimiento, ordenamiento FEFO (*First-Expired, First-Out* — primero en vencer, primero en salir) y devoluciones** en las siguientes rutas verificadas:

- **Alta de medicamento, lote y vencimiento:**
  - En backend, `Product` (`care/care/emr/models/product.py`) incluye `batch` (`JSONField`, validado como `ProductBatch.lot_number` en `care/care/emr/resources/inventory/product/spec.py`), `expiration_date` (`DateTimeField`), `standard_pack_size` y `purchase_price`.
  - En frontend, `AddSupplyDeliveryForm.tsx` (`care_fe/src/pages/Facility/services/inventory/externalSupply/deliveryOrder/AddSupplyDeliveryForm.tsx`) exige `batch_number` y `expiry_date` al registrar ingresos externos y crea el `Product` junto con el `SupplyDelivery`.
- **Existencias y descuento al dispensar:**
  - `InventoryItem` (`care/care/emr/models/inventory_item.py`) vincula `(product, location)` con `net_content`.
  - El stock no se resta incrementalmente a ciegas: `sync_inventory_item()` (`care/care/emr/resources/inventory/inventory_item/sync_inventory_item.py`) recalcula `net_content` sumando `SupplyDelivery` completados hacia la ubicación y restando salidas y `MedicationDispense` activos dentro de `InventoryLock`.
  - Al dispensar, `DispenseLotSelector.tsx` (`care_fe/src/pages/Facility/services/inventory/DispenseLotSelector.tsx`) consulta el inventario ordenado por `product__expiration_date` (**FEFO**), permite buscar por `lot_number` y bloquea visualmente lotes vencidos o próximos a vencer (`isProductRestrictedFromDispensing` en `care_fe/src/Utils/inventory.ts`).
- **Alertas visuales en inventario:**
  - `InventoryList.tsx` (`care_fe/src/pages/Facility/services/inventory/InventoryList.tsx`) muestra número de lote, semáforo `ExpiryStatusBadge` (`expired` / `expiring_soon` / `valid`), filtro por rango de vencimiento y resaltado amarillo cuando `net_content < 10`.
- **Devoluciones:**
  - En backend, `DeliveryOrderViewSet.perform_update()` (`care/care/emr/api/viewsets/inventory/delivery_order.py`) soporta órdenes de devolución de paciente (sin `origin`), reintegrando stock en `destination` vía `sync_inventory_item()` y emitiendo factura de reembolso (`generate_return_invoice` en `care/care/emr/resources/invoice/return_items_invoice.py`).

---

### No funciona / falta

| # | Hallazgo | Severidad | Evidencia |
|---|---|---|---|
| 1 | **El backend no valida vencimiento al dispensar:** `MedicationDispenseViewSet.create_with_inventory_lock()` solo verifica estado de la orden y stock (`net_content >= quantity`), sin revisar `product.expiration_date`. | **Bloqueante** | `care/care/emr/api/viewsets/medication_dispense.py#L107-L145` |
| 2 | **Lotes sin fecha se consideran válidos:** `Product.expiration_date` permite `null=True` y `getExpiryStatus(undefined)` retorna `"valid"`. Tampoco se exige `lot_number` en la API de `Product`. | **Bloqueante** | `care/care/emr/models/product.py#L16-L17`, `care_fe/src/Utils/inventory.ts#L23` |
| 3 | **Alertas de "Por vencer" apagadas por defecto:** `REACT_INVENTORY_EXPIRY_MONTH_OFFSET` es `null` por defecto en `care.config.ts`, por lo que nunca se marcan lotes como `"expiring_soon"`. Además, activarlo en `DispenseLotSelector.tsx` **también bloquea** dispensar esos lotes próximos a vencer. | **Alta** | `care_fe/care.config.ts#L367-L369`, `care_fe/src/Utils/inventory.ts#L67-L72` |
| 4 | **Criterio mensual vs. diario al vencer:** `getExpiryStatus` y `getExpirationDateThresholdForDispensing` usan `endOfMonth(today)`, permitiendo dispensar un lote hasta fin de mes aunque venza antes. | **Alta** | `care_fe/src/Utils/inventory.ts#L27-L31`, `care_fe/src/pages/Facility/services/inventory/utils.ts#L8-L17` |
| 5 | **Integridad de stock y bloqueos en DB:** `InventoryItem.net_content` carece de restricción en PostgreSQL (`CheckConstraint` `>= 0`) y el bloqueo distribuido (`Lock.release()` en `care/utils/lock.py`) no valida token de propiedad ni soporta clave de idempotencia ante reintentos. | **Alta** | `care/care/emr/models/inventory_item.py#L18-L29`, `care/care/utils/lock.py#L12-L30` |
| 6 | **Stock mínimo fijo y sin alertas globales:** `InventoryList.tsx` resalta fijo `< 10` sin umbral configurable por medicamento/ubicación ni panel de alertas proactivas. | **Media** | `care_fe/src/pages/Facility/services/inventory/InventoryList.tsx#L233-L235` |
| 7 | **Control específico de psicotrópicos y estupefacientes:** No existe libro de control regulado por el **MPPS** (*Ministerio del Poder Popular para la Salud*) ni campos obligatorios de prescriptor o motivo de merma/cuarentena/destrucción. | **Media** | `care/care/emr/models/product.py`, `care/care/emr/models/inventory_item.py` |

---

### Riesgos para Venezuela

- **Cortes eléctricos y relojes desajustados en PCs de hospitales y ASICs (*Áreas de Salud Integral Comunitaria*):** Al depender de la hora local del navegador (`new Date()` en `inventory.ts`) sin validación en servidor, cualquier equipo con fecha atrasada permite dispensar medicamentos vencidos.
- **Dispensación de lotes vencidos dentro del mes en curso:** Si la farmacia requiere bloqueo desde el día siguiente al vencimiento y no a fin de mes, `endOfMonth` expone al establecimiento a riesgo clínico y legal.
- **Concurrencia en taquillas y microcortes de red:** Si dos taquillas dispensan simultáneamente el mismo lote, la taquilla que pierde el bloqueo recibe un rechazo temporal (`HTTP 423`: recurso bloqueado); y si se corta la red justo al confirmar, reintentar sin clave única de operación (*idempotencia*) puede descontar el lote dos veces.
- **Auditoría sanitaria MPPS (psicotrópicos, devoluciones y mermas):** `InventoryItem.net_content` guarda únicamente el saldo actual mutable y no un historial inmutable de movimientos (quién entregó, devolvió, puso en cuarentena o dio de baja por vencimiento), dificultando inspecciones de psicotrópicos.

---

### Tareas propuestas

*(Referencia de esfuerzo: **XS** < 2 h · **S** ½–1 día · **M** 2–3 días · **L** 4–5 días)*

| ID | Tarea | Tamaño | Depende de |
|---|---|---|---|
| **M3-01** | **Validar vencimiento en servidor al dispensar:** En `MedicationDispenseViewSet.create_with_inventory_lock()` (y cualquier actualización de estado hacia `completed`), rechazar con `ValidationError` (`HTTP 400`, mensaje en español) si `product.expiration_date` es anterior a la fecha del servidor (`timezone.localdate()` en `America/Caracas`; si la política aprobada fuera mensual, comparar contra fin de mes). Alinear `care_fe/src/Utils/inventory.ts` y `utils.ts` con la misma regla diaria/mensual. *(Mientras no exista M3-02, lotes con `expiration_date=None` no se bloquean aquí).* | **S** | Confirmar con farmacia: ¿bloqueo por día exacto o fin de mes? |
| **M3-02** | **Lote y vencimiento obligatorios en medicamentos:** En `ProductWriteSpec`, exigir `batch.lot_number` no vacío y `expiration_date` para categorías farmacéuticas; en `care_fe/src/Utils/inventory.ts`, dejar de clasificar `expiration_date=undefined` como `"valid"` en medicamentos. | **S** | — |
| **M3-03** | **Activar alertas "Por vencer" sin romper dispensación:** Definir `REACT_INVENTORY_EXPIRY_MONTH_OFFSET=1` (1 mes) en `care_fe/care.config.ts` (default) y `.env.example`/`.env`. Verificar en `InventoryList.tsx` el badge amarillo `"expiring_soon"` y decidir en `DispenseLotSelector.tsx` (`isProductRestrictedFromDispensing`) si los lotes a 1 mes de vencer solo muestran alerta o también se bloquean al dispensar. | **XS** | — |
| **M3-04** | **Integridad de stock y resiliencia ante cortes de red:** Agregar restricción `net_content >= 0` en PostgreSQL (`InventoryItem.Meta.constraints`), usar token único en `Lock.release()` (o `select_for_update()`), y soportar clave de idempotencia (`Idempotency-Key`) en dispensación para evitar dobles descuentos tras microcortes. | **M** | — |
| **M3-05** | **Stock mínimo configurable:** Permitir configurar umbral mínimo por producto/ubicación en lugar del `< 10` fijo en `InventoryList.tsx` y exponer filtro/alerta de stock crítico. | **M** | M3-03 |
| **M3-06** | **Psicotrópicos, cuarentena y devoluciones en UI:** Definir con el MPPS los campos mínimos del libro de psicotrópicos (prescriptor, paciente, lote, saldo) y habilitar en UI el flujo visible de devoluciones y cuarentena sobre `DeliveryOrder`. | **L** | Definición normativa MPPS |
