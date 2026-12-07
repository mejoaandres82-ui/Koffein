# Koffein — validación consolidada del release candidate 0.3.4

**Fecha de corte de evidencia:** 2026-12-07  
**Rama consolidada:** release/koffein-commercial-pilot-2026-12-07  
**Base técnica:** V13 → V14 → V15 → Premium Experience Engine → micro-refinamientos 0.3.4  
**Destino comercial propuesto:** piloto de implementación supervisada, primero en staging HTTPS.

## 1. Resultado ejecutivo

La integración de software y el empaquetado automatizado pasan los contratos disponibles. El candidato es **presentable para vender un piloto de implementación**, pero no está aceptado para producción ni validado como plugin autoinstalable/SaaS.

## 2. Evidencia CI verificada en GitHub

| Flujo | Run | Resultado | Evidencia |
|---|---:|---|---|
| Premium Experience Engine | 47886100297 | PASS | Sintaxis JS/PHP, 56/56 pruebas, límites del catálogo y ZIP íntegro 0.3.4 |
| V15 Menu + 3D Serviceware | 47886100224 | PASS | 40/40 pruebas, sintaxis, contratos de catálogo, Coffee Lab, paquete de vista previa y paquete de fuentes 3D |
| Commerce Experience V14 | 47886100273 | PASS | 10/10 pruebas, revisión de assets aprobados, registro de aprobaciones y ausencia de claves privadas en frontend |
| Build integral previo V15 | 47783512658 | SUCCESS | Generación Blender/Cycles, sincronización de 62 conceptos, 29 modelos de serviceware, 29 renders y persistencia completados |

En la corrida PR del build V15 algunos pasos de regeneración fueron omitidos por las condiciones del workflow; la corrida integral 47783512658 sí ejecutó y completó la generación/sincronización.

## 3. Artefacto técnico

- Plugin: koffein-coffee-experience-v0.3.4.zip
- Tamaño reportado por GitHub Actions: 38,272,452 bytes (GitHub artifact wrapper).
- SHA-256: 16b184b231d245795bd16034f4eef1d6a8853d1ce21d9266037176c248bc80f7
- Artefacto: https://github.com/mejoaandres82-ui/Koffein/actions/runs/47886100297/artifacts/16089561708
- El ZIP pasó unzip -t sin errores en el workflow.
- ZIP instalable extraído del artefacto: `Koffein-Coffee-Experience-0.3.4.zip`, 40,350,513 bytes; SHA-256 `dd9c4c109c950680d68341b0f08db2fae9b05084a2f84c1dac7028f29ba6095c`; prueba `unzip -t`: PASS.
- Paquete de fuentes 3D del run V15: Artifact ID `16090196945`, 46,806,289 bytes.

El artefacto corresponde al código y assets del candidato 0.3.4; no implica que haya sido instalado o probado en el WordPress real de Koffein.

## 4. Inventario técnico confirmado

| Componente | Contenido | Estado comercial |
|---|---|---|
| Menú | 62 registros: 37 bebidas, 14 alimentos, 6 café en grano, 5 extras | Conciliación con el negocio pendiente |
| Conceptos de menú 3D | 62 GLB y 62 posters | Conceptuales, no aprobados |
| Serviceware | 29 GLB y 29 renders Cycles | Prototipos; ergonomía/material/fidelidad pendientes |
| Mapa menú-vajilla | 62 asignaciones a 29 SKUs | Propuesta artística, no vajilla real confirmada |
| Koffein Match | Motor determinista por taxonomía | Contrato probado; no análisis sensorial |
| Smart Pairing | Motor de reglas vacío por defecto | No hay pairings publicados |
| Coffee Lab | 27 fichas, 3 cafés de origen, 3 conceptos técnicos | Educación opcional; recetas/mediciones pendientes |
| Favoritos | Hasta 100 slugs locales por navegador | No son cuenta ni programa de lealtad |
| Analytics | Eventos locales y consentimiento para dataLayer | Sin colector ni dashboard persistente |
| Flavor Intelligence | Seed de 13 ingredientes y 8 relaciones | Investigación I+D; no integrado al runtime |
| Food/Beverage Replica Asset OS | Rama PR #14 | Excluida del release por fallo de tangentes MikkTSpace |

## 5. Controles de integridad preservados

- WooCommerce es la fuente de verdad del precio vivo, stock, variaciones, carrito y checkout del adaptador.
- Un producto no mapeado a una ficha exacta de WooCommerce no debe añadirse al carrito.
- Los conflictos del menú transcrito no se resuelven de forma arbitraria.
- Pairing requiere aprobación humana; el registro se mantiene vacío.
- Conceptos de producto y serviceware no se promueven a activos aprobados por el mero hecho de existir un GLB.
- Los eventos remotos requieren consentimiento explícito.
- No se colocan claves REST administrativas de WooCommerce en el navegador.

## 6. Bloqueos externos a CI

1. No se ha instalado la versión 0.3.4 en staging WordPress/WooCommerce.
2. No se ha completado una compra sandbox ni un pedido real de prueba.
3. Falta conciliar los 62 registros contra IDs, SKU, precios, variaciones y stock actuales.
4. Koffein debe aprobar nombres, ingredientes, alérgenos, claims, fotografías y conceptos 3D.
5. Los 29 prototipos de serviceware requieren revisión visual, dimensional, ergonómica y material.
6. La dependencia externa model-viewer y la CSP/caché/CDN deben verificarse en el entorno real.
7. El CMP, aviso de privacidad y consentimiento de analytics deben revisarse.
8. No hay evidencia de métricas reales de conversión, ticket promedio o retención.

## 7. Decisión de release

**PASS — candidato técnico para piloto comercial supervisado.**  
**NOT READY — producción, autoservicio, plugin genérico o SaaS.**

No se debe instalar en producción ni vender como sistema completo sin completar el checklist del cliente en docs/CLIENT_ACCEPTANCE_CHECKLIST.md.
