import type { Metadata } from "next";
import Link from "next/link";
import { ProductCard } from "@/components/product-card";
import { getProducts } from "@/lib/woocommerce";

export const metadata: Metadata = {
  title: "Nuestros cafés",
  description: "Explora los cafés de especialidad publicados por Koffein y sus presentaciones disponibles.",
};
export const revalidate = 120;

export default async function CafesPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  let products = null;
  let loadError = false;
  try {
    products = await getProducts({ perPage: 48, search: q });
  } catch {
    loadError = true;
  }

  return (
    <main className="inner-page">
      <section className="inner-hero">
        <span className="eyebrow">KOFFEIN / LA COLECCIÓN</span>
        <h1>Cafés para<br /><em>descubrir.</em></h1>
        <p>La selección disponible en la tienda oficial. Consulta cada café para conocer sus procesos y presentaciones vigentes.</p>
      </section>
      <section className="inner-collection">
        <div className="catalogue-toolbar">
          <span>{products ? `${products.length} productos publicados` : "Catálogo en línea"}</span>
          <form action="/cafes" method="get" className="search-form">
            <label className="visually-hidden" htmlFor="store-search">Buscar un café</label>
            <input id="store-search" type="search" name="q" placeholder="Buscar por café u origen" defaultValue={q} />
            <button type="submit" aria-label="Buscar">↗</button>
          </form>
        </div>
        {loadError ? (
          <div className="store-empty-state">
            <p>No pudimos consultar el catálogo. Puedes continuar en la tienda oficial de Koffein.</p>
            <a className="button button-primary" href="https://koffein.mx/">Abrir tienda oficial ↗</a>
          </div>
        ) : products?.length ? (
          <div className="product-grid">
            {products.map((product, index) => <ProductCard key={product.id} product={product} index={index} />)}
          </div>
        ) : (
          <div className="store-empty-state">
            <p>No encontramos cafés con esa búsqueda.</p>
            <Link className="text-link" href="/cafes">Limpiar búsqueda ↗</Link>
          </div>
        )}
      </section>
    </main>
  );
}