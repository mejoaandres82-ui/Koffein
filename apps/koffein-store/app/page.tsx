import Link from "next/link";
import { ProductCard } from "@/components/product-card";
import { TasteExplorer } from "@/components/taste-explorer";
import { getProducts } from "@/lib/woocommerce";

export const revalidate = 120;

export default async function HomePage() {
  let products = null;
  let loadError = false;

  try {
    products = await getProducts({ perPage: 3 });
  } catch {
    loadError = true;
  }

  return (
    <main>
      <section className="store-hero">
        <div className="hero-copy">
          <span className="eyebrow"><span className="eyebrow-line" /> CASA TOSTADORA · QUERÉTARO, MÉXICO</span>
          <p className="hero-kicker">El arte de hacer café.</p>
          <h1>Hay un mundo<br />antes de <em>la taza.</em></h1>
          <p className="hero-description">
            Cada café comienza mucho antes de llegar a tus manos: en el origen, en el proceso
            y en las decisiones que dan forma a cada tostado.
          </p>
          <div className="hero-actions">
            <Link className="button button-primary" href="/cafes">Descubrir nuestros cafés <span aria-hidden="true">↗</span></Link>
            <a className="text-link" href="https://koffein.mx/tostadora/">Conoce la tostadora <span aria-hidden="true">↓</span></a>
          </div>
          <div className="hero-footnote">
            <span>ORIGEN</span><i /> <span>PROCESO</span><i /> <span>TUESTE</span><i /> <span>PREPARACIÓN</span>
          </div>
        </div>
        <div className="hero-art">
          <div className="hero-image-frame">
            <img
              src="https://koffein.mx/wp-content/uploads/2026/09/koffein_barra_02.png"
              alt="Barra de Koffein, casa tostadora en Querétaro"
              fetchPriority="high"
            />
          </div>
          <span className="hero-art-note">KOFFEIN / CASA TOSTADORA</span>
          <span className="hero-art-index">01—04</span>
        </div>
        <div className="hero-bottom-line">
          <span>UNA CASA PARA DESCUBRIR EL CAFÉ</span>
          <a href="#explorar">DESLIZA PARA EXPLORAR ↓</a>
        </div>
      </section>

      <TasteExplorer />

      <section className="menu-discovery" id="carta">
        <div className="menu-discovery-copy">
          <span className="eyebrow">LA CARTA · KOFFEIN EN BARRA</span>
          <h2>Y si te quedas,<br /><em>hay más por probar.</em></h2>
          <p>
            La experiencia también sucede en la barra. Explora bebidas a base de espresso,
            métodos como V60, Chemex y AeroPress, además de matcha, tés, tisanas, cacao,
            frappés y smoothies.
          </p>
          <div className="menu-discovery-groups">
            <div>
              <span>CAFÉ Y MÉTODOS</span>
              <p>Espresso · Cappuccino · Latte · V60 · Chemex · Cold Brew</p>
            </div>
            <div>
              <span>OTRAS BEBIDAS</span>
              <p>Matcha · Té · Tisanas · Cacao · Frappés · Smoothies</p>
            </div>
            <div>
              <span>PARA ACOMPAÑAR</span>
              <p>Bagels · Bowls · Postres</p>
            </div>
          </div>
          <a
            className="button button-primary menu-discovery-button"
            href="https://koffein-digital-menu.koffein.workers.dev/"
            target="_blank"
            rel="noreferrer"
          >
            Explorar la carta completa <span aria-hidden="true">↗</span>
          </a>
          <p className="menu-discovery-note">
            Consulta la carta digital y confirma en barra la disponibilidad y las opciones del día.
          </p>
        </div>
        <a
          className="menu-discovery-photo"
          href="https://koffein-digital-menu.koffein.workers.dev/"
          target="_blank"
          rel="noreferrer"
          aria-label="Abrir la carta digital de Koffein"
        >
          <img
            src="https://koffein.mx/wp-content/uploads/2026/09/koffein_barra_04-1024x640.png"
            alt="Barra de Koffein, donde se preparan las bebidas"
            loading="lazy"
          />
          <span className="menu-discovery-photo-tag">KOFFEIN · EN BARRA</span>
          <span className="menu-discovery-photo-caption">UNA CARTA PARA EXPLORAR <b>↗</b></span>
        </a>
      </section>

      <section className="brand-statement">
        <div className="statement-mark">K.</div>
        <div>
          <span className="eyebrow">EL OFICIO DETRÁS DE CADA TAZA</span>
          <h2>El café se transforma.<br /><em>La curiosidad permanece.</em></h2>
        </div>
        <p>
          Koffein comparte que tuesta su café con energía de paneles solares y un tostador
          eléctrico de tecnología avanzada. Una forma de entender el oficio desde el origen
          hasta la preparación.
        </p>
      </section>

      <section className="coffee-stories" id="historias">
        <div className="coffee-stories-heading">
          <div>
            <span className="eyebrow">01 / COFFEE STORIES</span>
            <h2>Detrás de cada nombre,<br /><em>hay un lugar.</em></h2>
          </div>
          <p>El café no empieza en la bolsa. Empieza mucho antes: en una región, en una cosecha y en las decisiones que siguen.</p>
        </div>
        <div className="coffee-story-grid">
          <article className="coffee-story-card">
            <span className="coffee-story-number">STORY 001</span>
            <p className="coffee-story-origin">PUEBLA · PROCESO NATURAL</p>
            <h3>Bourbon<br /><em>Ámbar</em></h3>
            <p>Un nombre para recordar que detrás del café hay una variedad, un territorio y un trabajo que merece ser conocido.</p>
          </article>
          <article className="coffee-story-card">
            <span className="coffee-story-number">STORY 002</span>
            <p className="coffee-story-origin">VERACRUZ · PROCESO LAVADO</p>
            <h3>Dinastía<br /><em>Altamirano</em></h3>
            <p>El proceso forma parte de la historia del grano. Conocerlo abre preguntas más interesantes que una simple descripción de sabor.</p>
          </article>
          <article className="coffee-story-card coffee-story-card-featured">
            <span className="coffee-story-number">STORY 003</span>
            <p className="coffee-story-origin">UNA HISTORIA POR DESCUBRIR</p>
            <h3>El<br /><em>Mirador</em></h3>
            <p>Hay nombres que invitan a detenerse y preguntar. Acércate a la barra para conocer más sobre este café y su historia.</p>
            <a href="https://koffein.mx/contacto-visitanos/" className="text-link">Conocer en Koffein ↗</a>
          </article>
        </div>
        <p className="coffee-stories-footnote">Los nombres y procesos se presentan como referencias de café compartidas por Koffein; la disponibilidad actual se consulta en la tienda oficial o en barra.</p>
      </section>

      <section className="collection-section" id="coleccion">
        <div className="section-heading">
          <div>
            <span className="eyebrow">02 / LA COLECCIÓN</span>
            <h2>Conoce los cafés<br /><em>de la casa.</em></h2>
          </div>
          <div className="section-heading-side">
            <p>Origen, proceso y presentaciones disponibles directamente desde la tienda oficial.</p>
            <Link href="/cafes">Ver la colección completa ↗</Link>
          </div>
        </div>

        {loadError ? (
          <div className="store-empty-state">
            <span className="eyebrow">TIENDA TEMPORALMENTE NO DISPONIBLE</span>
            <p>No pudimos consultar el catálogo en este momento. La tienda oficial sigue disponible.</p>
            <a className="button button-primary" href="https://koffein.mx/">Visitar koffein.mx ↗</a>
          </div>
        ) : products?.length ? (
          <div className="product-grid">
            {products.map((product, index) => <ProductCard key={product.id} product={product} index={index} />)}
          </div>
        ) : (
          <div className="store-empty-state">
            <span className="eyebrow">NUEVA COLECCIÓN EN PREPARACIÓN</span>
            <p>Consulta los cafés y presentaciones disponibles en la tienda oficial.</p>
            <a className="button button-primary" href="https://koffein.mx/">Ver la tienda oficial ↗</a>
          </div>
        )}
      </section>

      <section className="journal-section" id="explorar">
        <div className="journal-heading">
          <span className="eyebrow">03 / KOFFEIN JOURNAL</span>
          <h2>Aprender también<br /><em>es parte de probar.</em></h2>
          <p>Pequeñas preguntas para mirar el café con más atención. Sin reglas para memorizar ni una forma correcta de disfrutarlo.</p>
        </div>
        <div className="journal-entries">
          <article>
            <span>01 — PROCESO</span>
            <h3>¿Natural o lavado?</h3>
            <p>Son formas distintas de procesar el café después de la cosecha. Conocer el proceso ayuda a entender una parte de su recorrido, sin convertirlo en una promesa automática de sabor.</p>
          </article>
          <article>
            <span>02 — TUESTE</span>
            <h3>¿Qué cambia en el tueste?</h3>
            <p>El tueste transforma el grano y define decisiones importantes antes de prepararlo. En Koffein, ese trabajo forma parte de la identidad de la casa tostadora.</p>
          </article>
          <article>
            <span>03 — ELECCIÓN</span>
            <h3>¿Cómo encuentro mi café?</h3>
            <p>No tienes que empezar sabiendo de variedades. Puedes empezar por el momento que quieres vivir y explorar desde ahí.</p>
          </article>
        </div>
      </section>

      <section className="solar-story">
        <div className="solar-photo">
          <img src="https://koffein.mx/wp-content/uploads/2026/09/koffein_barra_02.png" alt="Espacio de Koffein, casa tostadora" loading="lazy" />
          <span>QUERÉTARO · MÉXICO</span>
        </div>
        <div className="solar-copy">
          <span className="eyebrow">04 / EL OFICIO</span>
          <h2>El origen importa.<br /><em>Lo que hacemos después, también.</em></h2>
          <p>
            La casa tostadora de Koffein utiliza paneles solares para alimentar su tostador eléctrico.
            El trabajo continúa en la selección del café, su proceso y la preparación de cada taza.
          </p>
          <a className="text-link" href="https://koffein.mx/tostadora/">Conocer la tostadora ↗</a>
        </div>
      </section>

      <section className="visit-strip">
        <div>
          <span className="eyebrow">05 / ENCUÉNTRANOS</span>
          <h2>Hay cafés que se conocen<br /><em>mejor en la barra.</em></h2>
        </div>
        <a className="button button-light" href="https://koffein.mx/contacto-visitanos/">Visítanos en Querétaro ↗</a>
      </section>
    </main>
  );
}
