# Koffein Research-to-Production Protocol

## Objetivo
Separar investigación, decisiones y ejecución. ChatGPT elabora reportes; GitHub conserva versiones; validadores revisan estructura y coherencia; Blender consume especificaciones aprobadas.

El modo gratuito/manual **no conecta esta conversación directamente a GitHub Actions**: se copian resultados de ChatGPT a los archivos del expediente y se suben al repositorio. Una futura integración API es opcional y requiere configuración y posible costo.

## Expediente por producto
```
assets/product-intake/research/<product_id>/
  reference-manifest.json
  research-report.md
  research-report.json
  reference-analysis.json
  geometry-spec.json
  production-instructions.json
  quality-report.json
```
El inicializador crea solo archivos faltantes y nunca reemplaza reportes existentes.

## Cinco etapas
1. Investigación: prompt 01.
2. Análisis visual: prompt 02.
3. Especificación geométrica: prompt 03.
4. Auditoría independiente: prompt 04.
5. Handoff a producción: prompt 05.

Usa el orquestador 00 para conservar el ID y las rutas.

## Evidencia
- La transcripción del catálogo no es confirmación del servicio real.
- Las imágenes externas son referencias E2, no evidencia de identidad Koffein.
- E1 se reserva para hechos Koffein verificados o mediciones directas.
- Dimensiones desconocidas permanecen null.
- “2 oz” no es dimensión del recipiente ni altura de llenado.
- La dirección artística controla luz y composición, no identidad ni ingredientes.
- Se guardan fuentes, hallazgos y justificaciones concisas, no chain-of-thought privado.

## Comandos
```bash
npm run research:init -- --product-id espresso_doble
npm run research:validate -- --product-id espresso_doble
npm run research:test
node tools/research/validate-research-package.mjs --all
```
Para exigir autorización de producción: `node tools/research/validate-research-package.mjs --product-id espresso_doble --require-approved` (código 2 cuando sigue bloqueado).

Validez estructural no equivale a aprobación. Un expediente incompleto puede pasar validación estructural y permanecer bloqueado para build final.

## Conexión GitHub
La fábrica crea el expediente inicial tras buscar referencias. Los archivos existentes se conservan. GitHub Actions valida el expediente y ejecuta pruebas. El build final exige investigación y QA aprobadas, foto real aprobada, medidas justificadas y adaptador Blender compatible.

## Estado del piloto
El expediente inicial de espresso_doble procede solo de la transcripción V7. El manifiesto registró cero resultados de Openverse/Wikimedia. No se afirman fotos reales, medidas físicas, renders Blender ni GLB.
