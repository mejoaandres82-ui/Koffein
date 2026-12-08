# Koffein — validación del release 0.3.5

**Corte de evidencia:** 2026-12-08  
**Koffein code integration commit:** `0c9ab6ea7284f1b2e82f715c15b3ed848474b83f`  
**FloCafe code integration commit:** `f83600d3244093be98ec535ae7446c4582687e92`  
**Resultado:** integración de código fusionada y paquete instalable construido; instalación real en el sitio del cliente pendiente.

## 1. Resultado ejecutivo

La integración Koffein → FloCafe está incorporada en las ramas `main` de ambos repositorios. Los contratos automatizados y la construcción del plugin 0.3.5 pasaron en GitHub Actions. El ZIP instalable fue descargado, extraído del artefacto de Actions y verificado localmente con `unzip -t`.

Esto cierra la entrega de código y del paquete. **No certifica una instalación en el WordPress del cliente ni una escritura de inventario en una instancia FloCafe productiva.**

## 2. Integración fusionada

| Repositorio | PR | Commit integrado | Resultado |
|---|---:|---|---|
| `mejoaandres82-ui/FloCafe` | [#2](https://github.com/mejoaandres82-ui/FloCafe/pull/2) | `f83600d3244093be98ec535ae7446c4582687e92` | Fusionada en `main` |
| `mejoaandres82-ui/Koffein` | [#25](https://github.com/mejoaandres82-ui/Koffein/pull/25) | `0c9ab6ea7284f1b2e82f715c15b3ed848474b83f` | Fusionada en `main` |

## 3. Evidencia CI

| Repositorio / flujo | Run | Resultado comprobado |
|---|---:|---|
| FloCafe CI, HEAD de PR | [47986272806](https://github.com/mejoaandres82-ui/FloCafe/actions/runs/47986272806) | PASS: required-checks gate, auditoría npm, backend lint/TypeScript, build frontend, cuatro shards core, cuatro shards Playwright, Electron nativo, tooling Windows y pruebas de desinstalador |
| Koffein Commerce | [47986020026](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47986020026) | PASS: sintaxis JS/PHP, contrato de seguridad del bridge, detección de credenciales privadas y ZIP instalable |
| Koffein Premium Experience | [47986020146](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47986020146) | PASS: validación Premium y construcción del paquete |
| Koffein V15 Menu + 3D | [47986020057](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47986020057) | PASS: contratos de menú, Coffee Lab, geometría y paquete de vista previa/fuentes 3D |

En el run V15 de PR, los pasos de regeneración Blender/Cycles y sincronización de activos fueron omitidos por las condiciones del workflow para eventos de PR. No se presentan como una regeneración ejecutada en ese run. El ZIP instalable sí contiene los activos ya versionados.

El CI integral más reciente de FloCafe, sobre el HEAD actual de main, es el run [48137637043](https://github.com/mejoaandres82-ui/FloCafe/actions/runs/48137637043). Al corte de esta revisión seguía ejecutando los shards de core y Playwright; no se cuenta como PASS hasta que GitHub publique su conclusión. Los runs de push anteriores se cancelaron al entrar commits de cierre posteriores y no se usan como evidencia.

## 4. Artefacto instalable 0.3.5

- ZIP: `Koffein-Coffee-Experience-0.3.5-installable.zip`
- Tamaño del ZIP instalable: 40,360,460 bytes
- SHA-256: `90f2a862ff21eccc091281c03de236a456420c10201fad8678fc76dbb3b399d3`
- Verificación: `unzip -t` — PASS, sin errores.
- Contenido verificado: plugin principal, clase `class-kcx-flocafe-bridge.php`, assets y 91 modelos GLB (62 conceptos de menú + 29 modelos de serviceware).
- Artefacto original de GitHub Actions: [koffein-coffee-experience-v0.3.5](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47986020026/artifacts/16133589791).

## 5. Artefacto de instalación FloCafe Windows

- Artefacto: [flocafe-v3.16.0-windows-x64-supply-api-v141](https://github.com/mejoaandres82-ui/FloCafe/actions/runs/48137129251/artifacts/16202517124)
- Run de build: [48137129251 — PASS](https://github.com/mejoaandres82-ui/FloCafe/actions/runs/48137129251)
- Commit fuente: `c79fcc51169ebf271483e8f52e272907b4e7efa3`; la comparación con el commit de integración `f83600d` confirma que el único archivo adicional fue el workflow de empaquetado, sin cambios al código de la aplicación.
- Instalador: `flocafe-3.16.0-win-x64.exe`, 146,651,641 bytes.
- SHA-256 del instalador: `1304ed7dd18b1d46b8016f2dc9d973c20ce3a12056317e87360a8ffab5bea412`.
- ZIP del artefacto: 146,718,998 bytes; integridad ZIP PASS.
- Los cuatro archivos del manifiesto SHA-256 verificaron correctamente.
- Firma digital: no firmado; el build se generó sin certificado de publisher. No debe presentarse como instalador firmado para distribución pública.

## 6. Contrato funcional incluido

**FloCafe**
- Migración v141 y ledger durable `integration_supply_postings`.
- Endpoint `POST /api/integrations/v1/supplies/{id}/movements`.
- API key Bearer con scope mínimo `supplies:write`.
- Claim idempotente, movimiento, saldo, auditoría y respuesta persistida en una transacción.
- Replay exacto sin duplicar; 409 si se reutiliza la clave con otro payload.
- Pruebas HTTP, rollback, concurrencia multiproceso y restauración histórica desde v140.

**Koffein**
- Herramienta staff-only en WooCommerce → FloCafe Bridge.
- API key cifrada en WordPress con AES-256-GCM.
- Outbox durable: payload exacto guardado antes del envío.
- HTTPS/TLS verificado, redirects desactivados y clave idempotente estable.
- Reintentos solo para fallos de transporte, 429 y 5xx; 4xx/409 requieren revisión.
- Deshabilitado por defecto. El operador registra manualmente una recepción o devolución aceptada.

## 7. Frontera del producto

El bridge no es sincronización automática del stock WooCommerce, ERP, procurement ni cuentas por pagar. No crea proveedores, órdenes de compra, recetas, conversiones de unidades ni cuentas por pagar. Requiere que el insumo exista en FloCafe y que el operador use su ID y unidad base exactos.

WooCommerce continúa siendo la fuente de verdad para precio, disponibilidad, variaciones, carrito y checkout del menú. El catálogo transcrito de 62 registros no se considera conciliado hasta la aprobación del negocio; los conflictos y conceptos 3D no validados conservan sus etiquetas.

## 8. Bloqueos externos para producción

1. No hay URL ni acceso administrativo a un WordPress/WooCommerce de staging del cliente en esta ejecución; el plugin no está instalado en su sitio.
2. No hay una instancia FloCafe del cliente conectada para ejecutar la migración v141, habilitar la API y generar una API key `supplies:write`.
3. No existe aún una URL HTTPS estable y segura desde la que el WordPress alojado pueda alcanzar la instancia FloCafe local. No se configuró un túnel de producción ni hay una zona DNS disponible en la conexión Cloudflare actual.
4. No se ha realizado la conciliación física de un insumo ni una recepción/devolución real contra el inventario del restaurante.
5. El checklist del cliente sigue requerido para precios, SKU, variantes, ingredientes, alérgenos, contenido, consentimiento, pago sandbox, rollback y autorización de publicación.

No se habilitaron escrituras productivas ni se migró una base real durante esta entrega.

## 9. Decisión de release

**PASS — código fusionado, CI de PR aprobado, plugin 0.3.5 e instalador Windows NSIS construidos y verificados.**  
**PENDIENTE — CI integral final de main e instalación/aceptación en el entorno real del cliente.**

La versión se puede entregar como paquete instalable para una instalación supervisada. No debe anunciarse como instalación productiva ya desplegada ni como sincronización automática de inventario.
