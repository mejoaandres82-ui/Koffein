import Link from "next/link";
import {
  formatProductPrice,
  getOfficialProductUrl,
  getProductImage,
  type StoreProduct,
} from "@/lib/woocommerce";

export function ProductCard({ product, index = 0 }: { product: StoreProduct; index?: number }) {
  const image = getProductImage(product);
  return (
    <article className="product-card" style={{ animationDelay: `${Math.min(index * 65, 260)}ms` }}>
      <Link className="product-image-wrap" href={`/cafe/${product.slug}`}>
        {image ? (
          <img src={image.src} alt={image.alt || product.name} loading={index < 3 ? "eager" : "lazy"} />
        ) : (
          <div className="product-image-placeholder" aria-label="Imagen no disponible">K.</div>
        )}
        <span className="product-image-index">KOFFEIN / {String(index + 1).padStart(2, "0")}</span>
      </Link>
      <div className="product-card-body">
        <div className="product-meta">
          <span>{product.type === "variable" ? "CAFÉ · PRESENTACIONES" : "CAFÉ DE ESPECIALIDAD"}</span>
          {product.is_in_stock ? <span className="stock-indicator">DISPONIBLE EN TIENDA</span> : <span className="stock-out">AGOTADO</span>}
        </div>
        <h3><Link href={`/cafe/${product.slug}`}>{product.name}</Link></h3>
        <p className="product-price">{formatProductPrice(product)} MXN</p>
        <div className="product-card-actions">
          <Link href={`/cafe/${product.slug}`}>Descubrir el café <span aria-hidden="true">↗</span></Link>
          {product.is_in_stock && product.is_purchasable ? <a href={getOfficialProductUrl(product)}>Comprar en la tienda oficial <span aria-hidden="true">↗</span></a> : <span className="stock-out">No disponible para compra</span>}
        </div>
      </div>
    </article>
  );
}