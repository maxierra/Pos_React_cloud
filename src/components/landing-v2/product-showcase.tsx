"use client";

import Image from "next/image";
import { useState } from "react";
import { ShoppingCart, Boxes, Wallet, ReceiptText } from "lucide-react";

const screens = [
  { label: "Vender", icon: ShoppingCart, text: "Escaneá el código, elegí cómo cobrar y entregá el ticket.", image: "/banner/Tienda360_ Pantalla de ventas integral.png" },
  { label: "Stock", icon: Boxes, text: "Consultá existencias y detectá qué productos necesitás reponer.", image: "/banner/Panel de Inventario Tienda360.png" },
  { label: "Caja", icon: Wallet, text: "Seguí los ingresos y egresos de cada turno y revisá el cierre del día.", video: "jWTHrNC3TXU" },
  { label: "Facturar", icon: ReceiptText, text: "Mirá cómo configurar la facturación electrónica con ARCA.", video: "eKf_n6Twk7c" },
];

export function ProductShowcase() {
  const [selected, setSelected] = useState(0);
  const screen = screens[selected];
  return (
    <section id="sistema" className="lp-section win-system">
      <div className="lp-wrap">
        <h2>Del mostrador al cierre de caja</h2>
        <div className="win-tabs" role="group" aria-label="Explorar funciones">
          {screens.map(({ label, icon: Icon }, index) => (
            <button type="button" key={label} aria-pressed={index === selected} onClick={() => setSelected(index)}>
              <Icon size={18} />{label}
            </button>
          ))}
        </div>
        <p aria-live="polite">{screen.text}</p>
        {screen.image ? <Image src={screen.image} width={1536} height={1024} sizes="(max-width: 920px) 94vw, 890px" alt={screen.text} />
          : <iframe title={screen.text} src={`https://www.youtube-nocookie.com/embed/${screen.video}?rel=0`} allowFullScreen />}
      </div>
    </section>
  );
}
