import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight, BarChart3, Boxes, FileCheck2, Laptop, Mail, MessageCircle, QrCode,
  ScanLine, ShieldCheck, ShoppingCart, Smartphone, Store, Tablet, Users, Wallet, PlayCircle,
} from "lucide-react";

import { signIn } from "@/app/auth/actions";
import { getAllPlansConfig } from "@/app/app/subscription/actions";
import {
  AuthTextLink,
  authCommerceHeroImageUrl,
  authAlertError,
  authAlertSuccess,
  authInputClassName,
  authInputIconClassName,
  authPageBackgroundClass,
} from "@/components/auth/auth-shared";
import { Input } from "@/components/ui/input";
import { LoginPasswordInput } from "@/components/auth/login-password-input";
import { SubscriptionPlanCards } from "@/components/subscription-plan-cards";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

const devices = [
  { label: "PC", Icon: Laptop },
  { label: "Celular", Icon: Smartphone },
  { label: "Tablet", Icon: Tablet },
];

const features = [
  { title: "Punto de venta", detail: "Escaneo de códigos y gestión de ventas", Icon: ScanLine, tone: "text-cyan-300" },
  { title: "Facturación ARCA", detail: "Comprobantes electrónicos con CAE y QR fiscal", Icon: FileCheck2, tone: "text-violet-300" },
  { title: "Cobros con QR", detail: "Integración con Mercado Pago", Icon: QrCode, tone: "text-sky-300" },
  { title: "Caja diaria", detail: "Apertura, movimientos, arqueo y cierre", Icon: Wallet, tone: "text-emerald-300" },
  { title: "350.000 productos precargados", detail: "Búsqueda por código de barras", Icon: Boxes, tone: "text-amber-300" },
  { title: "Inventario y etiquetas", detail: "Control de stock y vencimientos", Icon: ShoppingCart, tone: "text-cyan-300" },
  { title: "Clientes y equipo", detail: "Cuenta corriente, proveedores y empleados", Icon: Users, tone: "text-violet-300" },
  { title: "Reportes mensuales", detail: "Ventas y facturación con exportación a Excel", Icon: BarChart3, tone: "text-emerald-300" },
];

function LoginDevices() {
  return (
    <ul aria-label="Dispositivos compatibles" className="grid grid-cols-3 gap-2">
      {devices.map(({ label, Icon }) => (
        <li key={label} className="flex min-w-0 items-center justify-center gap-1.5 rounded-xl border border-cyan-200/20 bg-cyan-100/[0.07] px-1.5 py-2.5 text-xs font-semibold text-cyan-50 sm:gap-2">
          <Icon className="size-4 shrink-0 text-cyan-300" aria-hidden="true" />
          {label}
        </li>
      ))}
    </ul>
  );
}

function LoginFeatures({ wide = false }: { wide?: boolean }) {
  return (
    <div>
      <h2 className="mb-3 text-sm font-bold text-white">Qué incluye Tienda360</h2>
      <ul className={cn("grid gap-2 sm:grid-cols-2", wide && "lg:grid-cols-4")}>
        {features.map(({ title, detail, Icon, tone }) => (
          <li key={title} className="flex min-w-0 items-start gap-2.5 rounded-xl border border-white/10 bg-white/[0.055] p-2.5">
            <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg bg-white/[0.08]", tone)}>
              <Icon className="size-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold leading-snug text-white">{title}</p>
              <p className="mt-0.5 text-xs leading-snug text-slate-300">{detail}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

type Props = {
  searchParams?: Promise<{ error?: string; success?: string; redirect?: string; from?: string }>;
};

export default async function LoginPage({ searchParams }: Props) {
  const [params, plans] = await Promise.all([searchParams, getAllPlansConfig().catch(() => null)]);
  const sp = params ?? {};
  const fromSaas = sp.from === "saas";
  const homeHref = fromSaas ? "/saas" : "/";
  const registerHref = fromSaas ? "/auth/register?from=saas" : "/auth/register";

  return (
    <div className={authPageBackgroundClass}>
      <main className="flex w-full flex-1 flex-col lg:mx-auto lg:max-w-[1160px] lg:px-6 lg:py-10">
        <section className="relative min-h-dvh w-full overflow-y-auto bg-[#071426] lg:hidden">
          <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[610px] bg-cover bg-center" style={{ backgroundImage: `url(${authCommerceHeroImageUrl})` }} />
          <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(3,39,82,.78)_0%,rgba(5,49,101,.94)_46%,#ddecfa_83%,#eef7ff_100%)]" />

          <div className="relative mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.1rem,env(safe-area-inset-top))]">
            <header className="flex items-center justify-between pt-2">
              <Link href={homeHref} className="flex items-center gap-2.5 text-white">
                <span className="flex size-10 items-center justify-center rounded-[14px] border border-white/20 bg-white/10 shadow-[inset_0_1px_0_rgba(255,255,255,.2),0_10px_28px_rgba(0,0,0,.2)] backdrop-blur">
                  <ShoppingCart className="size-5" />
                </span>
                <span className="text-xl font-black tracking-tight">Tienda<span className="text-sky-400">360</span></span>
              </Link>
              {plans ? <a href="#planes" className="rounded-lg border border-cyan-200/35 px-3 py-2 text-xs font-semibold text-cyan-50">Ver planes</a> : null}
            </header>

            <div className="pb-5 pt-6">
              <h1 className="text-[30px] font-black leading-tight tracking-tight text-white">Tu comercio, desde cualquier dispositivo</h1>
              <div className="mt-4">
                <LoginDevices />
              </div>
            </div>

          <div className="rounded-[28px] border border-white/90 bg-white p-6 shadow-[0_28px_80px_rgba(0,34,78,.32)]">
            <div className="mb-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-2xl font-black tracking-tight text-slate-950">¡Bienvenido!</h2>
                  <p className="mt-1 text-sm text-slate-400">Ingresá con tus datos de acceso</p>
                </div>
                <span className="flex size-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600"><ShieldCheck className="size-5" /></span>
              </div>
            </div>
            {sp.error ? authAlertError(sp.error) : null}
            {sp.success === "password_updated" ? authAlertSuccess("Contraseña actualizada. Ingresá con tu nueva contraseña.") : null}

            <form action={signIn} className="grid gap-5">
              <input type="hidden" name="redirect" value={sp.redirect ?? ""} />
              <div className="grid gap-2">
                <Label htmlFor="mobile-email" className="sr-only">Email</Label>
                <div className="relative">
                  <Mail className={authInputIconClassName} />
                  <Input id="mobile-email" name="email" type="email" required autoComplete="email" inputMode="email" className={cn(authInputClassName, "h-14 rounded-2xl border-0 bg-slate-100/80 text-base shadow-none focus-visible:bg-white focus-visible:ring-2")} placeholder="nombre@comercio.com" />
                </div>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="mobile-password" className="sr-only">Contraseña</Label>
                <LoginPasswordInput
                  id="mobile-password"
                  className="h-14 rounded-2xl border-0 bg-slate-100/80 text-base shadow-none focus-visible:bg-white focus-visible:ring-2"
                />
              </div>
              <div className="flex items-center justify-between gap-3 text-xs">
                <label className="flex items-center gap-2 text-slate-600"><input type="checkbox" name="remember" defaultChecked className="size-4 rounded border-slate-300 accent-blue-600" /> Recordarme</label>
                <AuthTextLink href="/auth/reset" className="text-xs">¿La olvidaste?</AuthTextLink>
              </div>
              <button type="submit" className="group flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 to-sky-500 text-base font-bold text-white shadow-[0_12px_28px_rgba(37,99,235,.3)] transition active:scale-[.99]">
                Iniciar sesión <ArrowRight className="size-5" />
              </button>
            </form>

            <div className="my-5 flex items-center gap-3 text-xs text-slate-400"><span className="h-px flex-1 bg-slate-200" /><span>o</span><span className="h-px flex-1 bg-slate-200" /></div>
            <Link href={registerHref} className="flex h-[52px] items-center justify-center gap-2 rounded-2xl bg-blue-50 text-sm font-bold text-blue-600 transition active:scale-[.99]">
              <Store className="size-4" /> Crear una cuenta
            </Link>
            <div className="mt-5 border-t border-slate-200 pt-4 text-center">
              <p className="text-xs font-bold text-slate-600">¿Necesitás ayuda?</p>
              <div className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-2 text-xs font-semibold text-blue-700">
                <a className="inline-flex items-center gap-1.5" href="mailto:soporte@tienda360.site"><Mail className="size-4" />soporte@tienda360.site</a>
                <a className="inline-flex items-center gap-1.5" href="https://wa.me/5491123145742" target="_blank" rel="noopener noreferrer"><MessageCircle className="size-4" />WhatsApp</a>
              </div>
            </div>
          </div>

            <section className="mt-5 rounded-[24px] border border-cyan-200/20 bg-[#0b1c36] p-4 shadow-xl">
              <LoginFeatures />
            </section>
          </div>
        </section>

        <div className="hidden w-full overflow-hidden rounded-[26px] border border-slate-500/25 bg-[#0a1122] text-white shadow-[0_28px_90px_-28px_rgba(0,0,0,.75)] lg:block">
          <div className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
            <section className="relative isolate flex min-w-0 flex-col overflow-hidden bg-[radial-gradient(ellipse_at_5%_70%,#124365_0%,transparent_52%),radial-gradient(ellipse_at_95%_4%,#372370_0%,transparent_50%),linear-gradient(145deg,#0b1930,#10163c)] px-8 py-7 xl:px-10">
              <div aria-hidden="true" className="pointer-events-none absolute -left-44 top-[54%] -z-10 size-[30rem] rounded-full border border-cyan-300/30 shadow-[0_0_40px_rgba(34,211,238,.22)]" />
              <Link href={homeHref} className="mb-6 inline-flex w-fit items-center gap-2 rounded-md text-lg font-black tracking-tight focus-visible:outline-2 focus-visible:outline-cyan-300">
                <Store className="size-5 text-cyan-300" aria-hidden="true" />
                <span>Tienda<span className="text-cyan-300">360</span></span>
              </Link>
              <h2 className="max-w-md text-balance text-[clamp(2rem,3.4vw,3.15rem)] font-black leading-[1.04] tracking-tight">
                Todo tu comercio <span className="text-cyan-300">en un solo lugar</span>
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-300 xl:text-base">
                Vendé y gestioná tu negocio desde PC, celular o tablet.
              </p>

              <div className="relative mx-auto my-6 w-full max-w-[500px]">
                <Image src="/tienda360-login-laptop.png" alt="Panel de gestión de Tienda360 en una notebook"
                  width={1752} height={897} sizes="(min-width: 1280px) 500px, 44vw"
                  className="ml-auto h-auto w-[91%] drop-shadow-[0_14px_20px_rgba(0,8,28,.7)]" />
                <div className="absolute bottom-0 left-[3%] aspect-[9/18] w-[19%] overflow-hidden rounded-[14px] border-2 border-cyan-100/65 bg-[#06152b] shadow-[0_8px_30px_rgba(0,8,28,.85)]">
                  <Image src="/images/saas-mobile/punto-de-venta.png" alt="Punto de venta de Tienda360 en el celular"
                    width={508} height={1137} sizes="100px"
                    className="h-full w-full scale-[1.12] object-cover" />
                </div>
              </div>

              <div className="mt-auto">
                <LoginDevices />
              </div>
            </section>

            <section aria-labelledby="login-heading" className="flex min-w-0 items-center border-l border-slate-400/15 px-7 py-9 xl:px-12">
              <div className="mx-auto w-full max-w-[380px]">
                <h1 id="login-heading" className="text-3xl font-black tracking-tight">Ingresá a Tienda360</h1>
                {sp.error ? authAlertError(sp.error) : null}
                {sp.success === "password_updated" ? authAlertSuccess("Contraseña actualizada. Ingresá con tu nueva contraseña.") : null}

                <form action={signIn} className="mt-7 grid gap-4">
                  <input type="hidden" name="redirect" value={sp.redirect ?? ""} />
                  <div className="grid gap-2">
                    <Label htmlFor="email" className="font-semibold text-slate-100">Correo electrónico</Label>
                    <div className="relative">
                      <Mail className={authInputIconClassName} aria-hidden="true" />
                      <Input id="email" name="email" type="email" required autoComplete="email"
                        className={cn(authInputClassName, "border-slate-500/60 bg-slate-800/40 text-slate-50 placeholder:text-slate-400 [color-scheme:dark]")}
                        placeholder="nombre@comercio.com" />
                    </div>
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="password" className="font-semibold text-slate-100">Contraseña</Label>
                    <LoginPasswordInput
                      id="password"
                      className="border-slate-500/60 bg-slate-800/40 text-slate-50 placeholder:text-slate-400 [color-scheme:dark]"
                    />
                    <Link href="/auth/reset" className="justify-self-end text-xs font-semibold text-cyan-300 hover:underline">Olvidé mi contraseña</Link>
                  </div>
                  <button type="submit" className="mt-2 h-12 w-full rounded-xl bg-indigo-600 text-sm font-bold text-white shadow-lg shadow-indigo-950/40 transition-colors hover:bg-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300">
                    Ingresar
                  </button>
                </form>

                <p className="mt-5 border-t border-slate-400/15 pt-4 text-center text-sm text-slate-300">
                  ¿No tenés cuenta?{" "}
                  <Link href={registerHref} className="font-semibold text-cyan-300 hover:underline">Crear cuenta</Link>
                </p>
                {plans ? (
                  <a href="#planes" className="mt-3 block text-center text-xs font-semibold text-cyan-300 hover:underline">
                    Ver planes y precios
                  </a>
                ) : null}
                <div className="mt-6 flex flex-wrap justify-center gap-x-4 gap-y-3 text-xs text-slate-300">
                  <Link href="/#tutoriales" className="inline-flex items-center gap-1.5 hover:text-cyan-200"><PlayCircle className="size-4" aria-hidden="true" />Videotutoriales</Link>
                  <a href="https://wa.me/5491123145742" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 hover:text-cyan-200"><MessageCircle className="size-4" aria-hidden="true" />WhatsApp</a>
                  <a href="mailto:soporte@tienda360.site" className="inline-flex items-center gap-1.5 hover:text-cyan-200"><Mail className="size-4" aria-hidden="true" />Email de soporte</a>
                </div>
              </div>
            </section>
          </div>
          <section className="border-t border-slate-400/15 bg-[#0d172b] px-6 py-5 xl:px-8">
            <LoginFeatures wide />
          </section>
        </div>
        {plans ? (
          <section id="planes" aria-labelledby="login-plans-title" className="scroll-mt-6 px-5 pb-8 pt-8 lg:px-0 lg:pb-0">
            <div className="mb-4">
              <h2 id="login-plans-title" className="text-2xl font-black tracking-tight text-white">Planes de suscripción</h2>
              <p className="mt-1 text-sm text-slate-300">Compará precios y ahorros. Todos los planes incluyen las mismas funciones.</p>
            </div>
            <SubscriptionPlanCards plans={plans} />
          </section>
        ) : null}
      </main>
    </div>
  );
}
