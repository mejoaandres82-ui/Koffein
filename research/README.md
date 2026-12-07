# Koffein Research-to-Production

## Propósito
Separar investigación, especificación, autorización y ejecución. ChatGPT prepara reportes mediante prompts versionados; GitHub conserva los entregables; los validadores revisan estructura, trazabilidad y reglas; Blender consume únicamente paquetes autorizados.

**Importante:** GitHub Actions no ejecuta automáticamente esta conversación de ChatGPT. En el flujo gratuito inicial se copia el prompt, se trabaja en ChatGPT con las fuentes y archivos del producto, y se guardan las salidas JSON/Markdown en el expediente del repositorio. No se requiere API pagada.

## Secuencia
1. Investigación: `research-report.md` + `research-report.json`.
2. Análisis visual: `reference-analysis.json`.
3. Geometría: `geometry-spec.json`.
4. Instrucciones: `production-instructions.json`.
5. Auditoría independiente: `quality-report.json`.
6. Aprobación humana: `approval.json`.
7. Handoff: `node tools/research/prepare-production-handoff.mjs --product-id <id>`.

## Prompts
Usa en orden `research/prompts/00-orchestrator.md` a `research/prompts/06-human-approval.md`. Adjunta catálogo, manifiesto de referencias, imágenes realmente disponibles y reportes anteriores. Pide archivos JSON completos y guárdalos en `assets/product-intake/research/<product_id>/`.

## Comandos
```bash
npm run research:init -- --product-id espresso_doble
npm run research:test
npm run research:validate -- --all
node tools/research/validate-research-packet.mjs --all
node tools/research/validate-research-packet.mjs --product-id espresso_doble
node tools/research/validate-research-packet.mjs --gate --product-id espresso_doble
node tools/research/prepare-production-handoff.mjs --product-id espresso_doble
node --test tools/research/test-validate-research-packet.mjs
```

`research:init` crea únicamente los archivos faltantes y preserva reportes ya editados. `--all` comprueba contrato y trazabilidad. `--gate` exige todas las aprobaciones. El handoff solo se crea si el gate pasa; no ejecuta Blender. Para convertirlo a la escena específica de Blender usa `npm run research:scene -- --product-id <id>`; añade `--build` únicamente cuando quieras ejecutar Blender y validar GLB.
El adaptador `tools/research/apply-approved-handoff.mjs` convierte el handoff con hashes verificados en `production-scene.generated.json` y ejecuta el modo `validate-final` del constructor, que comprueba el contrato final sin requerir Blender ni renderizar. Soporta solo `espresso_beverage` y exige perfil, escala, llenado, material y al menos dos fotos locales E1 aprobadas desde vistas distintas. Ejecuta `npm run research:scene -- --product-id espresso_doble` para preparar escena; usa `--build` solo tras autorización y con Blender instalado. El prompt 02 y el esquema permiten documentar fotografías propias como evidencia E1; las referencias de terceros siguen siendo E2/E3/E4.

## Evidencia y autoridad
- E1: dato Koffein confirmado por fuente primaria válida o medición directa. Una transcripción confirma lo que el menú transcribe, no que receta/precio sigan vigentes.
- E2: observación externa; inspiración, no identidad del producto Koffein.
- E3: estimación/prior; blockout únicamente.
- E4: dirección artística, iluminación y composición; no define geometría.

Dimensiones desconocidas permanecen `null`. Una imagen sin ancla métrica no define escala absoluta. Una referencia sin licencia clara no se considera autorizada para redistribución comercial. ChatGPT no puede aprobarse a sí mismo: la aprobación humana está en un archivo separado.

## Flujo manual con ChatGPT (sin API)
1. En GitHub abre `research/prompts/00-orchestrator.md` y el prompt de la etapa que corresponda.
2. Copia el prompt en esta conversación de ChatGPT y adjunta el contenido actual del expediente, el registro de referencias y fotografías disponibles.
3. Pide que ChatGPT devuelva el archivo completo, con su ruta exacta y JSON válido. Para análisis visual, las imágenes deben estar realmente adjuntas o accesibles; un enlace no inspeccionado no cuenta como análisis.
4. Copia la salida en el archivo correspondiente de `assets/product-intake/research/<product_id>/`, conservando los anteriores en el historial de Git.
5. Sube los cambios a la rama de trabajo y deja que GitHub Actions ejecute las validaciones.

Este modo usa ChatGPT como autor de reportes; GitHub Actions no puede invocar esta conversación por sí mismo. La automatización futura con API es opcional y requiere una integración y credenciales independientes.

## Conexión con Blender
El handoff de investigación ya tiene un adaptador para `espresso_beverage`: `tools/research/apply-approved-handoff.mjs`. Verifica las aprobaciones y hashes, traduce la geometría al contrato de la escena, y ejecuta `validate-final` sin renderizar. El render real y el GLB se generan únicamente con `--build` después de la autorización completa. Otros arquetipos requieren sus propios adaptadores Blender.

El workflow `KOFFEIN | APPROVED 3D PRODUCTION` permite preparar la escena o ejecutar Blender y exportar GLB desde GitHub Actions. Para usar `workflow_dispatch` debe integrarse primero este PR en la rama por defecto; no se ha fusionado automáticamente.

## Estado real del piloto `espresso_doble`
El expediente inicial está en `draft`, con ocho incógnitas, cero resultados en el manifiesto Openverse/Wikimedia, dimensiones `null`, QA sin ejecutar y aprobación pendiente. Por eso el build final sigue bloqueado correctamente. No hay todavía fotografías reales aprobadas ni medidas suficientes para afirmar que un modelo 3D fiel a Koffein existe.

El bloqueo no es un fallo del sistema: es la protección contra crear una taza, nivel de llenado o presentación ficticia.


## Editorial 3D corpus research

The corpus study is separate from approval of individual Koffein products. Its method is in `research/editorial-3d/00-research-plan.md`; target queries are in `query-plan.v1.json`.

- `npm run editorial3d:discover` searches Openverse and Wikimedia Commons and writes metadata-only results.
- `npm run editorial3d:analyze -- --batch-size 25` downloads license-prechecked references to a local cache and sends them only to a local Ollama runtime.
- `npm run editorial3d:stats` calculates robust summaries per archetype.
- The local image cache is excluded from Git. Metadata-only records never count as visually analyzed.
- Automatic vision analysis is not human approval; final selection requires holdout comparison and Blender render validation.
