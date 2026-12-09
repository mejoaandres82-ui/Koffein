import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://koffein-store.koffein.workers.dev"),
  title: {
    default: "Koffein — Café de especialidad, del origen a tu casa",
    template: "%s | Koffein",
  },
  description:
    "Conoce los cafés de Koffein, una casa tostadora en Querétaro. Explora sus orígenes, procesos y presentaciones disponibles.",
  openGraph: {
    type: "website",
    title: "Koffein — Casa Tostadora",
    description: "El arte de hacer café. Del origen a tu casa.",
    images: ["https://koffein.mx/wp-content/uploads/2026/09/koffein_barra_02.png"],
  },
};

function Header() {
  return (
    <header className="site-header">
      <Link className="brand" href="/" aria-label="Koffein, inicio">
        <img src="https://koffein.mx/wp-content/uploads/2026/09/Koffein-logo-trans.png" alt="Koffein" />
        <span className="brand-caption">CASA TOSTADORA · QUERÉTARO</span>
      </Link>
      <nav className="main-nav" aria-label="Navegación principal">
        <Link href="/cafes">Nuestros cafés</Link>
        <a href="https://koffein-digital-menu.koffein.workers.dev/" target="_blank" rel="noreferrer">La carta</a>
        <a href="https://koffein.mx/tostadora/">La tostadora</a>
        <a href="https://koffein.mx/contacto-visitanos/">Visítanos</a>
      </nav>
      <a className="header-action" href="https://koffein.mx/" aria-label="Abrir tienda oficial">
        Tienda oficial <span aria-hidden="true">↗</span>
      </a>
    </header>
  );
}

function Footer() {
  return (
    <footer className="site-footer">
      <div className="footer-main">
        <div className="footer-brand-column">
          <span className="footer-wordmark">Koffein.</span>
          <p>El arte de hacer café.</p>
          <span className="footer-location">CASA TOSTADORA · QUERÉTARO, MÉXICO</span>
        </div>

        <div className="footer-community">
          <span className="eyebrow">ÚNETE A LA COMUNIDAD</span>
          <h2>Siempre hay algo<br /><em>nuevo por descubrir.</em></h2>
          <p>Conoce nuevos cafés, lanzamientos y noticias de Koffein.</p>
          <a
            className="footer-instagram"
            href="https://www.instagram.com/koffein_mx/"
            target="_blank"
            rel="noreferrer"
          >
            <span className="footer-instagram-mark" aria-hidden="true">◎</span>
            Seguir a Koffein en Instagram <span aria-hidden="true">↗</span>
          </a>
        </div>

        <nav className="footer-links" aria-label="Explora Koffein">
          <span className="footer-column-title">EXPLORA</span>
          <Link href="/cafes">Nuestros cafés</Link>
          <a href="https://koffein-digital-menu.koffein.workers.dev/" target="_blank" rel="noreferrer">La carta del local</a>
          <a href="https://koffein.mx/tostadora/">La tostadora</a>
          <a href="https://koffein.mx/contacto-visitanos/">Contacto y visita</a>
          <a href="https://koffein.mx/">Tienda oficial</a>
        </nav>

        <div className="footer-legal">
          <span className="footer-column-title">INFORMACIÓN</span>
          <span>Política de privacidad</span>
          <span>Términos de Servicio</span>
          <p>Los enlaces legales se habilitarán cuando Koffein confirme sus direcciones oficiales.</p>
        </div>
      </div>

      <div className="footer-bottom">
        <span>© KOFFEIN CASA TOSTADORA · QUERÉTARO, MÉXICO</span>
        <span className="footer-credit">
          Infraestructura por{" "}
          <a href="https://glez-it.net/" target="_blank" rel="noreferrer">GLEZ IT ↗</a>
        </span>
      </div>
    </footer>
  );
}

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="es-MX">
      <head>
        <link rel="preconnect" href="https://koffein.mx" crossOrigin="anonymous" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Bodoni+Moda:wght@400;500;600;700&family=Manrope:wght@400;500;600;700;800&family=Space+Mono:wght@400;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <div className="store-shell">
          <Header />
          {children}
          <Footer />
        </div>
      </body>
    </html>
  );
}