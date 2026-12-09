"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function StoreError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    // Keep the page recoverable without exposing upstream details to customers.
  }, []);
  return (
    <main className="inner-page">
      <section className="inner-hero">
        <span className="eyebrow">KOFFEIN / CONEXIÓN</span>
        <h1>Volvamos<br /><em>a intentarlo.</em></h1>
        <p>La tienda no pudo completar esta consulta. No se ha realizado ningún pedido ni cobro.</p>
        <div className="hero-actions">
          <button className="button button-primary" onClick={() => reset()}>Reintentar ↗</button>
          <Link className="text-link" href="https://koffein.mx/">Abrir la tienda oficial</Link>
        </div>
      </section>
    </main>
  );
}