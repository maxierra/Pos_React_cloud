"use client";

import { useRef, useState, type FormEvent } from "react";
import { Download, X } from "lucide-react";

import { landingConfig } from "@/lib/landing-config";

export function DemoDownloadLink() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    const fields = new FormData(event.currentTarget);
    setError("");
    setPending(true);
    try {
      const response = await fetch(landingConfig.demoUrl("hero"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fields.get("fullName"),
          phone: fields.get("phone"),
          locality: fields.get("locality"),
          pcStatus: fields.get("pcStatus"),
          contactConsent: fields.has("contactConsent"),
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.downloadUrl) {
        setError(result.error || "No pudimos preparar la descarga. Probá de nuevo.");
        return;
      }
      dialog.current?.close();
      window.location.assign(result.downloadUrl);
    } catch {
      setError("No pudimos preparar la descarga. Probá de nuevo.");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <button className="lp-button" type="button" onClick={() => dialog.current?.showModal()}>
        Descargar demo <Download aria-hidden="true" />
      </button>
      <dialog ref={dialog} className="lp-demo-modal lp-demo-download-dialog" aria-labelledby="demo-download-title">
        <button className="lp-demo-modal-close" type="button" aria-label="Cerrar" onClick={() => dialog.current?.close()}>
          <X aria-hidden="true" />
        </button>
        <h2 id="demo-download-title">Descargá la demo gratis</h2>
        <p>Para usar Tienda360 necesitás Windows 10 u 11 y al menos 4 GB de RAM. Recomendamos 8 GB.</p>
        <form className="lp-demo-lead-form" onSubmit={submit}>
          <label>Nombre<input name="fullName" autoComplete="name" minLength={2} maxLength={120} required /></label>
          <label>Teléfono o WhatsApp<input name="phone" type="tel" autoComplete="tel" placeholder="Con código de área" maxLength={30} required /></label>
          <label>Localidad<input name="locality" autoComplete="address-level2" minLength={2} maxLength={120} required /></label>
          <label>
            ¿Tenés una PC con Windows 10 u 11?
            <select name="pcStatus" defaultValue="" required>
              <option value="" disabled>Elegí una opción</option>
              <option value="windows_10">Sí, con Windows 10</option>
              <option value="windows_11">Sí, con Windows 11</option>
              <option value="no">No</option>
              <option value="unsure">No estoy seguro/a</option>
            </select>
          </label>
          <label className="lp-demo-consent">
            <input name="contactConsent" type="checkbox" />
            Acepto que Tienda360 me contacte por teléfono o WhatsApp para ayudarme con la demo.
          </label>
          {error && <p className="lp-demo-error" role="alert">{error}</p>}
          <button className="lp-button" type="submit" disabled={pending}>
            {pending ? "Preparando descarga…" : "Continuar a la descarga"}
          </button>
        </form>
      </dialog>
    </>
  );
}
