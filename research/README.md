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
Usa en orden `prompts/00-orchestrator.md` a `prompts/06-human-approval.md`. Adjunta catálogo, manifiesto de referencias, imágenes realmente disponibles y reportes anteriores. Pide archivos JSON completos y guárdalos en `assets/product-intake/research/<product_id>/`.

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

## Límites actuales
El sistema produce un expediente validable y un handoff JSON. No conecta automáticamente esta conversación, no realiza análisis visual si las imágenes no se entregan al modelo, no instala Blender en Actions y no afirma que renders/GLB existen si no se han generado. La conexión del handoff con los adaptadores Blender será una integración posterior.
