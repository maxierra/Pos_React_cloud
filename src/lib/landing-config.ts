export const landingConfig = {
  whatsappNumber: "5491123145742",
  whatsappBase: "https://wa.me/5491123145742",
  loginUrl: "/auth/login",
  marketplaceUrl: "https://meli.la/1jBzy2P",
  demoUrl: (location: "hero" | "store_band" | "final" | "mobile_bar") =>
    `/api/store/microsoft?location=${location}`,
  demoUser: "admin",
  demoPassword: "admin123",
  advisorMessage: "Hola, quiero hablar con un asesor sobre Tienda360.",
  purchaseUrl: (location: "hero" | "price" | "final") =>
    `/api/store/mercadolibre?location=${location}`,
} as const;

export function whatsappUrl(message: string) {
  return `${landingConfig.whatsappBase}?text=${encodeURIComponent(message)}`;
}

export function canDownloadWindowsDemo(headers: Pick<Headers, "get">) {
  const userAgent = headers.get("user-agent") ?? "";
  const platform = headers.get("sec-ch-ua-platform")?.replace(/"/g, "").trim().toLowerCase();
  return headers.get("sec-ch-ua-mobile") !== "?1"
    && (!platform || platform === "windows")
    && /Windows NT/i.test(userAgent)
    && !/Android|iPhone|iPad|iPod|Mobile|Windows Phone/i.test(userAgent);
}

export const tutorials = [
  { id: "pdqgTZwxdeo", title: "Instalación de Tienda360", description: "Instalá Tienda360 en tu PC con Windows paso a paso." },
  { id: "mEWPzS6RD70", title: "Login y acceso", description: "Cómo ingresar al sistema por primera vez." },
  { id: "wgBDUPfH8Ak", title: "Nueva pantalla de productos", description: "Conocé la pantalla para cargar y gestionar tus productos." },
  { id: "1Afxe7Z_11c", title: "Ventas", description: "Cómo registrar una venta paso a paso." },
  { id: "g9BsqU3ZE8w", title: "Configuración de Mercado Pago", description: "Aprendé a configurar Mercado Pago en Tienda360." },
  { id: "jWTHrNC3TXU", title: "Caja diaria", description: "Cómo abrir, controlar y cerrar la caja." },
  { id: "hsSXo-roQ5E", title: "Reportes", description: "Consultá ventas y resultados con claridad." },
  { id: "J8Cxgc_l-iY", title: "Configuración", description: "Personalizá Tienda360 para tu comercio." },
  { id: "eKf_n6Twk7c", title: "Facturación electrónica", description: "Configurá y emití comprobantes de ARCA." },
  { id: "f8qx4hahRh4", title: "Inventario", description: "Controlá existencias y movimientos de stock." },
  { id: "NYDewU_XjI8", title: "Estadísticas", description: "Entendé las métricas principales del negocio." },
  { id: "TyNRPwxu6S0", title: "Etiquetas", description: "Diseñá e imprimí etiquetas para tus productos." },
] as const;
