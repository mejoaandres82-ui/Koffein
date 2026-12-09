import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatProductPrice, getProductBySlug, getProductImage, stripHtml } from "@/lib/woocommerce";

export const revalidate = 120;

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductBySlug(slug).catch(() => null);
  if (!product) return { title: "Café no encontrado" };
  return {
    title: product.name,
    description: stripHtml(product.short_description || product.description || product.name).slice(0, 160),
    openGraph: {
      title: product.name,
      description: stripHtml(product.short_description || product.description || "").slice(0, 160),
      images: product.images?.[0]?.src ? [product.images[0].src] : [],
    },
  };
}

export default async function CoffeePage({ params }: Props) {
  const { slug } = await params;
  const product = await getProductBySlug(slug).catch(() => null);
  if (!product) notFound();

  const image = getProductImage(product);
  const description = stripHtml(product.description || product.short_description || "");
  const attributes = product.attributes?.filter((attribute) => attribute.terms?.length) ?? [];

  return (
    <main className="product-detail-page">
      <div className="breadcrumb"><Link href="/">Inicio</Link><span>/</span><Link href="/cafes">Cafés</Link><span>/</span><span>{product.name}</span></div>
      <div className="product-detail-grid">
        <div className="product-detail-image">
          {image ? <img src={image.src} alt={image.alt || product.name} /> : <div className="product-image-placeholder">K.</div>}
          <span>FOTOGRAFÍA DE LA TIENDA OFICIAL</span>
        </div>
        <div className="product-detail-copy">
          <span className="eyebrow">KOFFEIN / CAFÉ DE ESPECIALIDAD</span>
          <h1>{product.name}</h1>
          <p className="detail-price">{formatProductPrice(product)} MXN</p>
          <p className="detail-description">{stripHtml(product.short_description || description)}</p>
          {attributes.length > 0 && (
            <div className="attribute-list">
              {attributes.map((attribute) => (
                <div className="attribute-row" key={attribute.id}>
                  <span>{attribute.name}</span>
                  <p>{attribute.terms.map((term) => term.name).join(" · ")}</p>
                </div>
              ))}
            </div>
          )}
          <div className="purchase-notice">
            <span className="eyebrow">PRESENTACIONES Y MOLIENDA</span>
            <p>Las opciones disponibles y el precio final se confirman en la ficha de compra oficial.</p>
          </div>
          <a className="button button-primary purchase-button" href={product.permalink}>
            Elegir presentación y comprar <span aria-hidden="true">↗</span>
          </a>
          <p className="purchase-footnote">La selección de peso y molienda, el carrito y el pago se realizan en la tienda oficial de Koffein.</p>
          <Link className="text-link back-link" href="/cafes">← Volver a la colección</Link>
        </div>
      </div>
    </main>
  );
}