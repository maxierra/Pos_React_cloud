import type { Metadata } from "next";
import { EtiquetasClient } from "./etiquetas-client";

export const metadata: Metadata = {
  title: "Imprimir etiquetas de góndola gratis — Tienda360",
  description: "Generá e imprimí etiquetas de góndola para tu kiosco, almacén o minimercado. Gratis, sin registro. Ingresá el nombre y precio de cada producto.",
  alternates: { canonical: "/etiquetas" },
};

export default function EtiquetasPage() {
  return <EtiquetasClient />;
}
