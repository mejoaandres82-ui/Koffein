import Link from "next/link";

export default function NotFound() {
  return (
    <main className="inner-page">
      <section className="inner-hero">
        <span className="eyebrow">KOFFEIN / COLECCIÓN</span>
        <h1>Este café<br /><em>no está aquí.</em></h1>
        <p>No encontramos esa ficha en el catálogo publicado.</p>
        <Link className="button button-primary" href="/cafes">Volver a nuestros cafés ↗</Link>
      </section>
    </main>
  );
}