# Koffein — validación del release 0.3.5

**Corte de evidencia:** 2026-12-08  
**Koffein main:** \`0c9ab6ea7284f1b2e82f715c15b3ed848474b83f\`  
**FloCafe main (API de inventario):** \`f83600d3244093be98ec535ae7446c4582687e92\`  
**Resultado:** integración de código fusionada y paquete instalable construido; instalación real en el sitio del cliente pendiente.

## 1. Resultado ejecutivo

La integración Koffein → FloCafe está incorporada en las ramas \`main\` de ambos repositorios. Los contratos automatizados y la construcción del plugin 0.3.5 pasaron en GitHub Actions. El ZIP instalable fue descargado, extraído del artefacto de Actions y verificado localmente con \`unzip -t\`.

Esto cierra la entrega de código y del paquete. **No certifica una instalación en el WordPress del cliente ni una escritura de inventario en una instancia FloCafe productiva.**

## 2. Integración fusionada

| Repositorio | PR | Commit integrado | Resultado |
|---|---:|---|---|
| \`mejoaandres82-ui/FloCafe\` | [#2](https://github.com/mejoaandres82-ui/FloCafe/pull/2) | \`f83600d3244093be98ec535ae7446c4582687e92\` | Fusionada en \`main\` |
| \`mejoaandres82-ui/Koffein\` | [#25](https://github.com/mejoaandres82-ui/Koffein/pull/25) | \`0c9ab6ea7284f1b2e82f715c15b3ed848474b83f\` | Fusionada en \`main\` |

## 3. Evidencia CI

| Repositorio / flujo | Run | Resultado comprobado |
|---|---:|---|
| FloCafe CI, HEAD de PR | [47986272806](https://github.com/mejoaandres82-ui/FloCafe/actions/runs/47986272806) | PASS: required-checks gate, auditoría npm, backend lint/TypeScript, build frontend, cuatro shards core, cuatro shards Playwright, Electron nativo, tooling Windows y pruebas de desinstalador |
| Koffein Commerce | [47986020026](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47986020026) | PASS: sintaxis JS/PHP, contrato de seguridad del bridge, detección de credenciales privadas y ZIP instalable |
| Koffein Premium Experience | [47986020146](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47986020146) | PASS: validación Premium y construcción del paquete |
| Koffein V15 Menu + 3D | [47986020057](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47986020057) | PASS: contratos de menú, Coffee Lab, geometría y paquete de vista previa/fuentes 3D |

En el run V15 de PR, los pasos de regeneración Blender/Cycles y sincronización de activos fueron omitidos por las condiciones del workflow para eventos de PR. No se presentan como una regeneración ejecutada en ese run. El ZIP instalable sí contiene los activos ya versionados.

El CI de FloCafe para el commit squash de \`main\` se inició como run [48136159824](https://github.com/mejoaandres82-ui/FloCafe/actions/runs/48136159824); consultar su conclusión antes de tratar ese run posterior al merge como PASS. La aceptación del PR ya había pasado el required-checks gate.

## 4. Artefacto instalable 0.3.5

- ZIP: \`Koffein-Coffee-Experience-0.3.5-installable.zip\`
- Tamaño del ZIP instalable: 40,360,460 bytes
- SHA-256: \`90f2a862ff21eccc091281c03de236a456420c10201fad8678fc76dbb3b399d3\`
- Verificación: \`unzip -t\` — PASS, sin errores.
- Contenido verificado: plugin principal, clase \`class-kcx-flocafe-bridge.php\`, assets y 91 modelos GLB (62 conceptos de menú + 29 modelos de serviceware).
- Artefacto original de GitHub Actions: [koffein-coffee-experience-v0.3.5](https://github.com/mejoaandres82-ui/Koffein/actions/runs/47986020026/artifacts/16133589791).

## 5. Contrato funcional incluido

**FloCafe**
- Migración v141 y ledger durable \`integration_supply_postings\`.
- Endpoint \`POST /api/integrations/v1/supplies/{id}/movements\`.
- API key Bearer con scope mínimo \`supplies:write\`.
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

## 6. Frontera del producto

El bridge no es sincronización automática del stock WooCommerce, ERP, procurement ni cuentas por pagar. No crea proveedores, órdenes de compra, recetas, conversiones de unidades ni cuentas por pagar. Requiere que el insumo exista en FloCafe y que el operador use su ID y unidad base exactos.

WooCommerce continúa siendo la fuente de verdad para precio, disponibilidad, variaciones, carrito y checkout del menú. El catálogo transcrito de 62 registros no se considera conciliado hasta la aprobación del negocio; los conflictos y conceptos 3D no validados conservan sus etiquetas.

## 7. Bloqueos externos para producción

1. No hay URL ni acceso administrativo a un WordPress/WooCommerce de staging del cliente en esta ejecución; el plugin no está instalado en su sitio.
2. No hay una instancia FloCafe del cliente conectada para ejecutar la migración v141, habilitar la API y generar una API key \`supplies:write\`.
3. No existe aún una URL HTTPS estable y segura desde la que el WordPress alojado pueda alcanzar la instancia FloCafe local. No se configuró un túnel de producción ni hay una zona DNS disponible en la conexión Cloudflare actual.
4. No se ha realizado la conciliación física de un insumo ni una recepción/devolución real contra el inventario del restaurante.
5. El checklist del cliente sigue requerido para precios, SKU, variantes, ingredientes, alérgenos, contenido, consentimiento, pago sandbox, rollback y autorización de publicación.

No se habilitaron escrituras productivas ni se migró una base real durante esta entrega.

## 8. Decisión de release

**PASS — código fusionado, contratos CI aprobados y ZIP 0.3.5 íntegro.**  
**PENDIENTE — instalación y aceptación en el entorno real del cliente.**

La versión se puede entregar como paquete instalable para una instalación supervisada. No debe anunciarse como instalación productiva ya desplegada ni como sincronización automática de inventario.
