import { getAppBaseUrl } from "@/lib/app-base-url";
import { whatsappUrl } from "@/lib/landing-config";
import {
  CORREO_ARGENTINO_TRACKING_PORTAL,
  correoArgentinoTrackingUrl,
} from "@/lib/store-shipping";
import { sendTransactionalEmail, type SendEmailResult } from "@/lib/resend-server";

export async function sendDesktopPurchaseEmail(params: {
  to: string;
  customerName: string;
  orderId: string;
}): Promise<SendEmailResult> {
  const purchaseUrl = `${getAppBaseUrl()}/comprar/exito?order=${encodeURIComponent(params.orderId)}`;
  const supportUrl = whatsappUrl("Hola, necesito ayuda para descargar o instalar Tienda360 Full.");
  const lines = [
    `Hola ${params.customerName},`,
    "",
    "¡Gracias por tu compra! Tu pago se acreditó y ya podés descargar Tienda360 Full.",
    "",
    `Abrí el enlace de tu compra desde tu PC con Windows: ${purchaseUrl}`,
    "Tocá «Descargar Tienda360 Full» y elegí «Instalar» en Microsoft Store.",
    "",
    "Datos de acceso al programa:",
    "Usuario: admin",
    "Contraseña: admin123",
    "",
    "Si necesitás ayuda con la descarga o instalación, te atendemos de lunes a sábado, de 10 a 18 h.",
    `Soporte por WhatsApp: ${supportUrl}`,
    "",
    "— Equipo Tienda360",
  ];
  return sendTransactionalEmail(params.to, "Tu descarga de Tienda360 Full está lista", lines.join("\n"));
}

export async function sendStoreWelcomeEmail(params: {
  to: string;
  customerName: string;
  businessName: string;
  password: string;
  trackingToken: string;
  includesHardware: boolean;
}): Promise<SendEmailResult> {
  const base = getAppBaseUrl();
  const loginUrl = `${base}/auth/login`;
  const trackingUrl = `${base}/pedido/${params.trackingToken}`;

  const lines = [
    `Hola ${params.customerName},`,
    "",
    "¡Gracias por tu compra! Tu cuenta ya está activa.",
    "",
    `Negocio: ${params.businessName}`,
    `Email de acceso: ${params.to}`,
    `Contraseña temporal: ${params.password}`,
    "",
    `Ingresá acá: ${loginUrl}`,
    "",
    "Por seguridad, cambiá tu contraseña después del primer ingreso (Configuración o «Olvidé mi contraseña»).",
  ];

  if (params.includesHardware) {
    lines.push(
      "",
      "Tu combo con hardware está en preparación para despacho.",
      "Todavía no tiene número de Correo Argentino; te lo enviamos por mail cuando lo despachemos.",
      "",
      "Podés ver el estado de preparación acá:",
      trackingUrl
    );
  }

  lines.push("", "— Equipo POS");

  return sendTransactionalEmail(params.to, "Tu acceso al POS ya está listo", lines.join("\n"));
}

export async function sendStoreShippedEmail(params: {
  to: string;
  customerName: string;
  trackingNumber: string;
  trackingCarrier: string | null;
  trackingToken: string;
}): Promise<void> {
  const base = getAppBaseUrl();
  const trackingUrl = `${base}/pedido/${params.trackingToken}`;

  const lines = [
    `Hola ${params.customerName},`,
    "",
    "Tu pedido de hardware ya fue despachado.",
    "",
    `Transportista: ${params.trackingCarrier?.trim() || "Correo Argentino"}`,
    `Nº de seguimiento: ${params.trackingNumber}`,
    "",
  ];

  if (!params.trackingCarrier || /correo/i.test(params.trackingCarrier)) {
    lines.push(
      `Consultar envío (número precargado): ${correoArgentinoTrackingUrl(params.trackingNumber)}`,
      `O pegalo en el formulario de Correo Argentino: ${CORREO_ARGENTINO_TRACKING_PORTAL}`,
      ""
    );
  }

  lines.push(`Ver detalle del pedido: ${trackingUrl}`, "", "— Equipo POS");

  await sendTransactionalEmail(params.to, "Tu pedido fue despachado", lines.join("\n"));
}
