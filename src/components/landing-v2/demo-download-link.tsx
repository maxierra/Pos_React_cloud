"use client";

import { useRef, useState, type FormEvent } from "react";
import { Download, MessageCircle, X } from "lucide-react";

import { landingConfig, whatsappUrl } from "@/lib/landing-config";

import { trackMetaCustomEvent, trackMetaEvent } from "@/components/analytics/meta-pixel";

const demoChat = whatsappUrl(
  "¡Hola! 👋 Quiero probar Tienda360 gratis durante 3 días. ¿Me pueden enviar el enlace de descarga para instalarlo en mi PC con Windows?",
);

export function DemoDownloadLink({ canDownload }: { canDownload: boolean }) {
  const [sent, setSent] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || sent) return;

    const fields = new FormData(event.currentTarget);
    setError("");
    setPending(true);
    try {
      const response = await fetch(landingConfig.demoUrl("hero") + (canDownload ? "" : "&intent=contact"), {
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
      if (!response.ok || (canDownload ? !result.downloadUrl : !result.requested)) {
        setError(result.error || "No pudimos preparar la descarga. Probá de nuevo.");
        return;
      }
      trackMetaEvent("Lead", { content_name: canDownload ? "Demo Windows" : "Solicitud por WhatsApp" });
      if (!canDownload) {
        setSent(true);
        window.location.assign(demoChat);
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
      <button className="win-action win-trial" type="button" onClick={() => {
        trackMetaCustomEvent("ClickDemo");
        dialog.current?.showModal();
      }}>
        {canDownload ? <Download size={18} aria-hidden="true" /> : <MessageCircle size={18} aria-hidden="true" />}
        {canDownload ? "Probar gratis 3 días" : "Pedir demo gratis"}
      </button>
      <dialog ref={dialog} className="lp-demo-modal lp-demo-download-dialog" aria-labelledby="demo-download-title">
        <button className="lp-demo-modal-close" type="button" aria-label="Cerrar" onClick={() => dialog.current?.close()}>
          <X aria-hidden="true" />
        </button>
        <h2 id="demo-download-title">{sent ? "Recibimos tu solicitud" : canDownload ? "Descargá la demo gratis" : "Pedí tu demo de 3 días"}</h2>
        {sent ? <>
          <p role="status">Guardamos tus datos. Tocá <strong>Enviar</strong> en WhatsApp para pedir el enlace de la demo para tu PC.</p>
          <a className="lp-button" href={demoChat}>Abrir WhatsApp</a>
        </> : <>
        <p>Para usar Tienda360 necesitás Windows 10 u 11 y al menos 4 GB de RAM. Recomendamos 8 GB.</p>
        {!canDownload && <p>La demo se descarga desde una PC. Al continuar, guardaremos tus datos y se abrirá WhatsApp con el mensaje listo para enviar.</p>}
        <form className="lp-demo-lead-form" onSubmit={submit}>
          <label>Nombre<input name="fullName" autoComplete="name" minLength={2} maxLength={120} required /></label>
          <label>Teléfono o WhatsApp<input name="phone" type="tel" autoComplete="tel" placeholder="Con código de área" maxLength={30} required /></label>
          <label>Localidad<input name="locality" autoComplete="address-level2" minLength={2} maxLength={120} required /></label>
          {canDownload ? <label>
            ¿Tenés una PC con Windows 10 u 11?
            <select name="pcStatus" defaultValue="" required>
              <option value="" disabled>Elegí una opción</option>
              <option value="windows_10">Sí, con Windows 10</option>
              <option value="windows_11">Sí, con Windows 11</option>
              <option value="no">No</option>
              <option value="unsure">No estoy seguro/a</option>
            </select>
          </label> : <input type="hidden" name="pcStatus" value="unsure" />}
          <label className="lp-demo-consent">
            <input name="contactConsent" type="checkbox" required={!canDownload} />
            Acepto que Tienda360 me contacte por teléfono o WhatsApp para ayudarme con la demo.
          </label>
          {error && <p className="lp-demo-error" role="alert">{error}</p>}
          <button className="lp-button" type="submit" disabled={pending}>
            {pending ? "Enviando…" : canDownload ? "Continuar a la descarga" : "Solicitar demo por WhatsApp"}
          </button>
        </form>
        </>}
      </dialog>
    </>
  );
}
