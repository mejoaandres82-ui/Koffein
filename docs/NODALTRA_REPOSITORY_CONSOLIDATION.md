# Consolidación del monorepo NODALTRA

## Objetivo

Este repositorio concentra el núcleo NODALTRA y los productos de agro, economía, adquisición comercial y contabilidad. La consolidación mantiene los límites entre dominios: compartir contratos y eventos no significa compartir tablas privadas ni habilitar despliegues de manera automática.

## Mapa de dominios

| Dominio | Ubicación | Responsabilidad y estado |
|---|---|---|
| Agro y pecuario | apps/nodaltra-api/src/agro-economic-intelligence.mjs, apps/nodaltra-api/src/agro-livestock-intelligence.mjs, apps/nodaltra-api/src/agro-network.mjs | Inteligencia económica agropecuaria, datos oficiales, canal de ingestión y red productiva. El código y las migraciones 021–026 ya existían en el núcleo; requieren validación operativa y de datos antes de producción. |
| Red económica | apps/nodaltra-api/src/economic-network.mjs y packages/nodaltra-postgres-command-ledger/migrations | Proveedores, catálogo, oferta/demanda, pedidos B2B y flujos de red. No confundir esta red transaccional con el CRM de prospección comercial. |
| Economic Acquisition OS | products/economic-acquisition-os | Importación íntegra del proyecto de adquisición: descubrimiento de organizaciones, screening y CRM. Configurado inicialmente para Querétaro. Google Places y Gemini requieren credenciales y posible facturación; Instagram sólo mediante Graph API autorizado. La aplicación conserva la política de no scraping arbitrario y no exporta en bloque contenido de Places. |
| Accountant OS | products/accountant-os | Importación íntegra del proyecto contable: API Worker, portal, OIDC/JWKS, tenant scoping, intake de documentos por referencia externa, invitaciones de un solo uso, alertas internas, especificación v4, migraciones 0001–0010 y pruebas PostgreSQL. Es una base técnica ejecutable, no un sistema contable integral listo para producción. |
| Plataforma y desarrollo | apps/nodaltra-api, packages/nodaltra-postgres-command-ledger, packages/koffein-contracts y docs/NODALTRA_* | Runtime Cloudflare, Hyperdrive, Postgres, contratos, auditoría, idempotencia, seguridad, backups, arquitectura, rendimiento y brechas de ejecución. Los paquetes con nombre histórico Koffein se conservan para no romper compatibilidad; su presencia no define la marca ni el alcance comercial. |

## Integración Agro → Accountant

La integración se mantiene mediante un contrato de eventos versionado y una API de ingesta autenticada. Accountant valida el mapeo de organización, credenciales de un solo uso/revocables, idempotencia en PostgreSQL, aislamiento RLS y entrada contable en estado de borrador. No contabiliza automáticamente ni aplica tratamiento fiscal. La especificación está en products/accountant-os/specification/extensions/nodaltra-agro-accounting-integration.openapi.yaml; el código y las pruebas están en products/accountant-os/apps/api/src y products/accountant-os/tests/postgres.

No se debe compartir directamente la base de datos de ambos dominios ni saltarse los contratos. Los eventos agropecuarios deben conservar origen, unidad, periodo, moneda, versión de esquema y trazabilidad. Una decisión de contabilización seguirá requiriendo las validaciones y autorizaciones definidas por Accountant.

## Seguridad y coste

- Accountant permanece en modo de referencias documentales administradas por el cliente: los archivos permanecen en el proveedor del cliente; no se incorpora R2 como requisito.
- No cargar expedientes, estados bancarios ni datos fiscales reales hasta completar identidad real, base de datos dedicada, permisos del proveedor documental, privacidad, backups y gates de release.
- Economic Acquisition no debe guardar contraseñas, cookies, mensajes privados ni perfiles obtenidos por scraping. Los conectores externos se habilitan sólo con credenciales y permisos válidos.
- Los despliegues permanecen manuales y protegidos. La importación de código no crea bindings, secretos, bases de datos, credenciales ni despliegues.
- Los documentos de estado de cada subproyecto prevalecen sobre cualquier descripción de marketing de este mapa.

## Alcance explícitamente excluido

La vertical de restaurantes y Restaurant OS no forma parte del alcance activo de NODALTRA, ni se incluye en demos o propuestas comerciales. Los artefactos históricos de Koffein permanecen en sus rutas actuales por compatibilidad y trazabilidad; el README anterior fue archivado en docs/archive/KOFFEIN_README_PRE_NODALTRA_CONSOLIDATION.md.

## Procedencia de la importación

El manifiesto docs/IMPORT_MANIFEST.json registra los repositorios, commits, rutas, tamaños y hashes originales de los 137 archivos importados. Se compararon los hashes Git de los 23 archivos de Economic Acquisition y los 114 de Accountant; todos coinciden con sus fuentes.

## Validación del monorepo

El workflow raíz .github/workflows/nodaltra-imported-products.yml activa las comprobaciones de ambos productos desde sus nuevos directorios. Los workflows originales de cada repositorio se preservan dentro de sus snapshots; GitHub Actions no ejecuta workflows almacenados en subcarpetas de productos, por lo que el workflow raíz define los jobs efectivos del monorepo.