# KOFFEIN — Motion Storyboard V13

## Principio de dirección

Movimiento sensorial, contenido legible y acción simple. Las duraciones son objetivos de diseño para prototipado, no una medición biológica ni una promesa de conversión. La interacción debe sentirse controlada, con easing natural y sin bucles decorativos constantes.

## Coreografía por escena

| Escena | Elemento | Movimiento objetivo | Duración | Disparador | Fallback |
|---|---|---|---:|---|---|
| First encounter | Hero copy | Opacity + translateY corto, stagger | 650–900 ms | Entrada inicial | Visible estático |
| First encounter | Grano 3D | Rotación lenta y pausada; drag manual | Continua, baja velocidad | Viewport visible | Fotografía/fallback del stage |
| Product discovery | Tarjetas | Fade + translateY 14–18 px, stagger corto | 450–650 ms | Cambio de categoría / viewport | Mostrar inmediatamente |
| Product discovery | Tarjeta 2.5D | Tilt de hasta 2.5° en desktop | Respuesta 120–220 ms | Puntero | Sin inclinación en touch/reduced motion |
| Sensory detail | Fotografía | Parallax ligero y glare localizado | 300–650 ms | Puntero/scroll | Foto estática |
| Product detail | Ficha | Entrada/salida de modal y focus management | 180–260 ms | Click / Escape | Cambio instantáneo |
| Shortlist | Guardar | Feedback de estado, color y etiqueta | 160–220 ms | Click | Texto y estado aria-pressed |
| Selection dock | Dock | Mostrar estado y contador | 180–250 ms | Primera selección | Elemento visible sin transición |
| Scroll context | Progress | Escala horizontal según scroll | Ligado al scroll | Scroll nativo / Lenis | Barra oculta, navegación sigue |

## Lenguaje por familia de producto

| Familia | Capa visual recomendada | Evitar |
|---|---|---|
| Espresso / calientes | Vapor fino, crema, reflejo en cerámica, macro de textura | Humo denso, crema irreal, turbulencia excesiva |
| Métodos | Flujo de vertido en macro, gotas y recipiente | Simular receta/caudal que no esté confirmado |
| Cold Brew / frías | Condensación, refracción, burbuja discreta | Cubos flotantes o hielo imposible |
| Té / tisanas | Movimiento suave de hojas y color de infusión | Ingredientes no confirmados |
| Matcha | Polvo fino, superficie, gesto de batido | Partículas que oculten el producto |
| Cacao | Textura, vapor y superficie | Decoración de ingredientes no presentes |
| Frappé / smoothies | Cuerpo viscoso, condensación, capas de textura | Simular toppings o receta no aprobada |
| Alimentos | Macro de corte, miga y superficie | Efectos 3D que deformen proporciones |
| Café en grano | Giro de bolsa/producto y detalle de origen | Etiqueta generada o texto de empaque falso |

## Reglas de movimiento

- Un solo elemento principal en movimiento por escena.
- No animar párrafos completos si compiten con lectura.
- Mantener precio y CTA estables; evitar moverlos durante la decisión.
- No autoplay de vídeo ni sonido.
- La rotación 3D debe poder pausarse y no ejecutarse para quien prefiere movimiento reducido.
- No instalar smooth-scroll como dependencia obligatoria.
- Las animaciones deben ser interrumpibles; no atrapar al usuario en una secuencia vinculada al scroll.
- El movimiento en móvil debe ser mínimo y nunca requerir hover.

## Presupuesto de rendimiento provisional

- El documento HTML mantiene una sola escena Three.js existente; no crear una escena por tarjeta.
- El GLB solo se descarga cuando su ficha se abre y el manifiesto tiene un src aprobado.
- Limitar pixel ratio del renderer a 1.4–1.6 en equipos de consumo.
- Preferir GLB con geometría optimizada y texturas en formatos comprimidos cuando el pipeline lo soporte.
- Lazy-load de imágenes bajo el primer viewport; mantener hero con prioridad.
- Verificar LCP/INP/CLS en staging antes de fijar budgets definitivos.
