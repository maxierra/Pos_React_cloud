import { MessageCircle } from "lucide-react";

import { whatsappUrl } from "@/lib/landing-config";
import styles from "./checkout.module.css";

export function DownloadSupport({ compact = false }: { compact?: boolean }) {
  const href = whatsappUrl("Hola, necesito ayuda para descargar o instalar Tienda360 Full.");

  if (compact) {
    return (
      <div className={styles.support}>
        <MessageCircle size={34} aria-hidden="true" />
        <div>
          <a href={href} target="_blank" rel="noopener noreferrer">Soporte por WhatsApp</a>
          <p>Ayuda con la descarga o instalación. Lunes a sábado, de 10 a 18 h.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-4 rounded-xl border border-emerald-200 bg-white p-4 text-left text-sm text-slate-700">
      <p className="font-semibold text-emerald-950">¿Necesitás ayuda para descargar o instalar Tienda360?</p>
      <p className="mt-1">Nuestro equipo de soporte técnico te atiende de lunes a sábado, de 10 a 18 h.</p>
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-2 inline-block font-semibold text-emerald-800 underline underline-offset-4"
      >
        Escribir a soporte por WhatsApp
      </a>
    </div>
  );
}
