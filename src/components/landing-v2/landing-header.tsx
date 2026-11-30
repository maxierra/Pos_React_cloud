import Image from "next/image";

export function LandingHeader() {
  return (
    <header className="lp-header">
      <div className="lp-wrap lp-nav">
        <a className="lp-brand" href="#top" aria-label="Tienda360, ir al inicio"><Image src="/newlogo.jpeg" alt="" width={38} height={38} /><span>Tienda360</span></a>
        <nav aria-label="Navegación principal"><a href="#sistema">El sistema</a><a href="#como">Cómo funciona</a><a href="#tutoriales">Tutoriales</a><a href="#preguntas">Preguntas</a></nav>
        <a className="lp-button lp-button-small" href="#precio">Ver opciones</a>
      </div>
    </header>
  );
}
