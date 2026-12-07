# Koffein — sistema de diseño premium

## Dirección

Editorial, café de especialidad, cálido, táctil y cinematográfico. La marca del establecimiento conserva su nombre y logotipo. No se reemplaza por una marca NODALTRA ni por una identidad generada.

## Tokens existentes en el plugin

| Token | Valor | Uso |
|---|---|---|
| Espresso | #110E0B | Fondo principal |
| Roasted surface | #211A14 | Tarjetas/superficies |
| Warm ivory | #F1E4D3 | Texto principal |
| Cream soft | #D9C9B8 | Texto secundario |
| Muted | #AD9D8E | Metadatos |
| Copper | #B87945 | CTA/acento |
| Gold | #D8B78E | Destacados/foco |
| Line | rgba(241,228,211,.15) | Separación |

Tipografías actuales: Georgia/Times para titulares editoriales; Inter/Helvetica/Arial para controles y lectura. Deben validarse con el branding oficial antes de fijar como manual definitivo.

## Reglas de experiencia

- El producto, su nombre, precio y CTA tienen prioridad sobre decoración.
- Nunca usar texto claro sobre superficie clara.
- Las tarjetas no deben reemplazar el orden de categorías ni el contexto del menú.
- Las etiquetas DEMO, CONCEPTO, PROTOTIPO y POR VALIDAR se mantienen visibles donde corresponda.
- Un modelo 3D no sustituye una foto cuando la fidelidad del producto todavía no está aprobada.
- Los controles funcionan con teclado/touch, no solo hover.
- Los diálogos deben poder cerrarse, conservar foco y comunicar sus estados.
- Las recomendaciones explican su fundamento; no presentan una puntuación opaca como ciencia sensorial.
- El carrito y los enlaces de compra no esperan una animación de entrada para estar disponibles.

## Koffein Match

Diseño funcional:
- Filtros de familia y temperatura separados.
- Estado activo con aria-pressed.
- Una primera recomendación y hasta dos alternativas.
- Razón legible basada en categoría del menú.
- Precio y caption de procedencia.
- CTA de carrito solo para productos simples disponibles y comprables según WooCommerce.
- Handoff para productos variables.
- Estado de consulta en barra cuando no existe producto comprable.

No se asignan colores o etiquetas para intensidad, dulzor o perfil sensorial si no hay datos validados.

## Movimiento y accesibilidad

La capa existente utiliza IntersectionObserver, transiciones CSS y pointer effects para dispositivos con puntero fino. Se desactiva parte del movimiento con prefers-reduced-motion; la nueva sección Match no depende de animaciones. WCAG 2.3.3 es una referencia de nivel AAA para permitir desactivar animación no esencial iniciada por interacción; la implementación no debe declararse certificada por ello.

## Reglas de responsive

- Móvil primero para QR: controles tocables y filtros envolventes.
- En móvil, las tarjetas Match pasan a una sola columna.
- No depender de hover.
- Imágenes con loading lazy y decoding async.
- El contenido mantiene legibilidad cuando no existe WebGL.

## Verificación aún pendiente

No se ha realizado auditoría de contraste completa ni inspección visual en navegador móvil/escritorio con el WordPress real. La aceptación final requiere revisar foco, diálogos, zoom, textos largos, errores de imágenes, reduced motion y estados de carrito.
