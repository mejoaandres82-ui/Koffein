"use client";

import { useState } from "react";
import Link from "next/link";

const moments = [
  {
    id: "begin",
    label: "Quiero empezar el día con intención.",
    response: "No buscas solamente activarte. Quieres elegir cómo empieza tu día. Explora los cafés disponibles y encuentra uno que quieras convertir en parte de tu ritual.",
    action: "Explorar los cafés",
    href: "/cafes",
  },
  {
    id: "pause",
    label: "Necesito hacer una pausa de verdad.",
    response: "A veces el valor está en detenerse unos minutos y prestar atención. Conoce el trabajo que hay detrás de una taza, desde el tueste hasta la preparación.",
    action: "Conocer la casa tostadora",
    href: "https://koffein.mx/tostadora/",
  },
  {
    id: "curiosity",
    label: "Quiero probar algo que todavía no conozco.",
    response: "La curiosidad también se cultiva. Empieza por conocer los cafés, sus orígenes y los procesos que Koffein comparte en su colección.",
    action: "Ver la colección",
    href: "/cafes",
  },
  {
    id: "share",
    label: "Quiero compartir algo con alguien.",
    response: "Un café puede ser una excusa para encontrarse. Descubre la selección de la casa o conoce el espacio donde se prepara.",
    action: "Conocer Koffein",
    href: "https://koffein.mx/contacto-visitanos/",
  },
];

export function TasteExplorer() {
  const [selected, setSelected] = useState<string | null>(null);
  const result = moments.find((moment) => moment.id === selected);

  return (
    <section className="taste-explorer" aria-labelledby="taste-explorer-title">
      <div className="taste-explorer-intro">
        <span className="eyebrow">ANTES DE ELEGIR / UNA PREGUNTA</span>
        <h2 id="taste-explorer-title">¿Qué momento<br /><em>quieres crear?</em></h2>
        <p>No necesitas conocer variedades, regiones ni métodos para empezar. A veces basta con saber qué estás buscando.</p>
        <span className="taste-explorer-note">NO ES UN TEST DE PERSONALIDAD. ES UN PUNTO DE PARTIDA.</span>
      </div>

      <div className="taste-explorer-panel">
        <span className="taste-explorer-index">K / DISCOVERY 001</span>
        <p className="taste-explorer-question">Hoy, el café podría ser para…</p>
        <div className="taste-explorer-options" role="group" aria-label="Elige el momento que buscas">
          {moments.map((moment, index) => (
            <button
              className={selected === moment.id ? "taste-option is-selected" : "taste-option"}
              type="button"
              key={moment.id}
              aria-pressed={selected === moment.id}
              onClick={() => setSelected(moment.id)}
            >
              <span className="taste-option-number">0{index + 1}</span>
              <span>{moment.label}</span>
              <span className="taste-option-arrow" aria-hidden="true">↗</span>
            </button>
          ))}
        </div>
        <div className="taste-explorer-result" aria-live="polite">
          {result ? (
            <>
              <p>{result.response}</p>
              {result.href.startsWith("/") ? (
                <Link className="text-link" href={result.href}>{result.action} ↗</Link>
              ) : (
                <a className="text-link" href={result.href}>{result.action} ↗</a>
              )}
            </>
          ) : (
            <p className="taste-explorer-hint">Elige una opción. No hay respuestas correctas; solo distintas maneras de acercarte al café.</p>
          )}
        </div>
      </div>
    </section>
  );
}
