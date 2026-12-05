# Workflow de investigación con ChatGPT

1. Abre el expediente del producto y copia los archivos actuales.
2. Inicia con `prompts/research/00-ORCHESTRATOR.md` y `01-PRODUCT-RESEARCH.md`.
3. Proporciona el ID exacto, fuentes y fotos reales disponibles.
4. Solicita el contenido completo de los archivos de salida, no solo un resumen.
5. Continúa por prompts 02–05 en orden, usando los resultados reales previos.
6. Sustituye solo los archivos correspondientes en `assets/product-intake/research/<product_id>/`.
7. Sube los cambios a la rama de desarrollo o a un PR.
8. GitHub Actions validará estructura y coherencia.
9. No cambies manualmente estados de aprobación para saltarte bloqueos.

ChatGPT es autor manual de reportes en esta configuración, no un servicio oculto de GitHub Actions. Sin API configurada no escribe automáticamente en futuras ejecuciones.
