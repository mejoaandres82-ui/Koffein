# KOFFEIN — Premium Design Experience V10

## Objetivo

Elevar la experiencia digital de Koffein — Casa Tostadora con una dirección visual editorial, cinematográfica e interactiva. La interfaz conserva la base HTML/JS nativa de la V9 y agrega una escena 3D WebGL real, profundidad 3D por fotografía, transiciones de imagen y microinteracciones comerciales.

## Qué se integró en V10

- **Three.js 0.187.0:** escena WebGL real de un grano de café construido con geometría 3D; el visitante puede cambiar la orientación con puntero o toque. Rotación automática con control de pausa. En `prefers-reduced-motion`, no hay rotación automática; el objeto sigue siendo manipulable manualmente.
- **Fotografías con profundidad:** perspectiva, inclinación 3D por puntero, desplazamiento parallax de la imagen, reflejo suave y respuesta táctil en los marcos fotográficos existentes. Incluye fotografías de portada, cocina, equipo y colección de origen que estén presentes en el HTML.
- **Lightbox accesible:** cada fotografía principal dispone de un control de ampliación y una vista modal con cierre por botón, Escape o clic fuera.
- **Transiciones editoriales:** revelado de imágenes y bloques al entrar en viewport, navegación activa, barra de progreso de lectura y microinteracciones en botones.
- **Tarjetas 3D:** inclinación ligera en tarjetas de productos y cafés de origen en dispositivos con puntero fino.
- **Responsive y movimiento reducido:** tratamiento móvil y respeto a `prefers-reduced-motion`.
- **Fallback progresivo:** si no se puede cargar Three.js o el navegador no dispone de WebGL, la sección mantiene una composición alternativa; el menú y los enlaces no dependen del motor 3D.

## Repositorios de diseño y tecnología investigados

| Repositorio | Licencia / compatibilidad | Decisión |
|---|---|---|
| [greensock/GSAP](https://github.com/greensock/GSAP) | Motor de animación agnóstico de framework. Ya se encontraba en V9 con ScrollTrigger. | Conservar como secuenciador de transiciones. |
| [darkroomengineering/lenis](https://github.com/darkroomengineering/lenis) | MIT; v1.3.30 en la base previa. | Conservar para desplazamiento suave progresivo. |
| [mrdoob/three.js](https://github.com/mrdoob/three.js) | MIT; versión 0.187.0 verificada en `package.json` del repositorio. | Integrado para la escena WebGL del grano. |
| [codrops/ScrollBasedLayoutAnimations](https://github.com/codrops/ScrollBasedLayoutAnimations) | MIT; patrones de transición de layouts e imágenes basados en scroll. | Inspiración de dirección y ritmo; adaptación nativa a la estructura existente. |
| [codrops/Staggered3DGridAnimations](https://github.com/codrops/Staggered3DGridAnimations) | MIT, pero el README advierte que la demo incluye una versión de prueba de GSAP SplitText, disponible bajo GSAP Club. | Referencia visual solamente; no se incorporó SplitText ni su trial. |
| [magicuidesign/magicui](https://github.com/magicuidesign/magicui) | MIT; componentes React/Tailwind. | Referencia para profundidad, estados y microinteracciones; no se importó el stack React/Tailwind. |
| [DavidHDev/react-bits](https://github.com/DavidHDev/react-bits) | El README identifica licencia MIT + Commons Clause; no asumir que equivale a MIT simple. | Referencia visual solamente; no se copió código. |
| [ibelick/motion-primitives](https://github.com/ibelick/motion-primitives) | MIT; componentes basados en Motion y Tailwind para React; el proyecto se describe en beta. | Referencia visual solamente; no se importó su dependencia React/Tailwind. |
| [davidjerleke/embla-carousel](https://github.com/davidjerleke/embla-carousel) | MIT; carrusel ligero y agnóstico de framework. | Candidato para una futura galería de orígenes; no se añadió porque las secciones actuales ya tienen navegación propia. |

## Compatibilidad técnica

La aplicación sigue siendo HTML, CSS y JavaScript nativo; no requiere migración a React. Three.js se carga como módulo ES desde jsDelivr (`three@0.187.0`). GSAP, ScrollTrigger y Lenis permanecen en las versiones fijadas en la V9.

**Requiere conexión a internet** para Google Fonts y las bibliotecas CDN. Para publicar en producción se recomienda instalar y fijar dependencias en el build o servirlas desde un CDN propio con política de caché, además de implementar una CSP acorde. Al abrir el HTML directamente con `file://`, los módulos ES remotos pueden bloquearse por CORS; servirlo por HTTP/HTTPS (por ejemplo, un hosting estático) es la ruta de prueba recomendada.

## Qué significa “3D” en esta entrega

- La escena del grano es geometría 3D WebGL real.
- Las fotografías siguen siendo imágenes 2D; su efecto de perspectiva, inclinación, parallax y reflejo es una presentación 3D CSS interactiva. No se afirma que cada foto sea un modelo volumétrico reconstruido.
- Para objetos 3D individuales por SKU (bolsas, tazas, vasos) se necesitarán modelos GLB/GLTF autorizados o escaneos/fotogrametría de los productos reales.

## Validaciones ejecutadas

- HTML parseado y estructura principal presente.
- Scripts inline y módulo Three.js pasan `node --check`.
- IDs y enlaces internos revisados.
- La descarga CDN/WebGL real no se considera comprobada en este entorno; el prototipo incluye fallback y requiere prueba en un navegador con red habilitada.

## Próximos pasos de producción

1. Obtener logo en SVG/PNG optimizado y derechos de uso de cada fotografía.
2. Crear modelos GLB/GLTF de las bebidas y bolsas prioritarias con fotografías de Koffein.
3. Convertir CDN imports a dependencias fijadas en un build y probar rendimiento en móvil real.
4. Validar contraste, teclado, lectores de pantalla y `prefers-reduced-motion` con auditoría de accesibilidad.
5. Añadir analítica de interacciones y rutas de compra con consentimiento y eventos de ecommerce confirmados.