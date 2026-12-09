import Link from "next/link";
import { ProductCard } from "@/components/product-card";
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
          <a href="#coleccion">DESLIZA PARA EXPLORAR ↓</a>
        </div>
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

      <section className="collection-section" id="coleccion">
        <div className="section-heading">
          <div>
            <span className="eyebrow">01 / LA COLECCIÓN</span>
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

      <section className="solar-story">
        <div className="solar-photo">
          <img src="https://koffein.mx/wp-content/uploads/2026/09/koffein_barra_02.png" alt="Espacio de Koffein, casa tostadora" loading="lazy" />
          <span>QUERÉTARO · MÉXICO</span>
        </div>
        <div className="solar-copy">
          <span className="eyebrow">02 / EL OFICIO</span>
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
          <span className="eyebrow">03 / ENCUÉNTRANOS</span>
          <h2>Hay cafés que se conocen<br /><em>mejor en la barra.</em></h2>
        </div>
        <a className="button button-light" href="https://koffein.mx/contacto-visitanos/">Visítanos en Querétaro ↗</a>
      </section>
    </main>
  );
}