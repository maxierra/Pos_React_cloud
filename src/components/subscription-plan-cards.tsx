import Link from "next/link";
import { BadgeCheck, Check, Clock, Crown, Loader2, Rocket, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type PlanKey = "monthly" | "semester" | "annual";

type PlanConfig = {
  amount: number;
  currency: string;
  title: string;
  days: number;
  planKey: PlanKey;
};

export type SubscriptionPlans = Record<PlanKey, PlanConfig>;

const PLAN_FEATURES = [
  "Facturación electrónica ARCA",
  "350.000 productos precargados",
  "Cobros con QR de Mercado Pago",
  "Punto de venta y caja diaria",
  "Control de inventario y stock",
  "Reportes mensuales de ventas y facturación",
  "Lectores de códigos de barras",
  "Acceso desde PC, celular y tablet",
];

const PLAN_UI = {
  monthly: {
    name: "Plan Mensual",
    period: "mes",
    description: "Pagá mes a mes.",
    surface: "border-sky-300/20 bg-[radial-gradient(ellipse_at_top_right,#17436a_0%,transparent_55%),linear-gradient(155deg,#142b45,#0c1728)]",
    accent: "text-sky-200",
    icon: "border-sky-300/25 bg-sky-300/10",
    button: "border-sky-300/35 bg-sky-300/10 text-sky-50 hover:bg-sky-300/20",
    Icon: Clock,
  },
  semester: {
    name: "Plan Semestral",
    period: "6 meses",
    description: "Pagá seis meses en un solo pago.",
    surface: "border-violet-300/75 bg-[radial-gradient(ellipse_at_top_right,#6d3dad_0%,transparent_62%),linear-gradient(155deg,#302459,#15142d)]",
    accent: "text-violet-200",
    icon: "border-violet-300/30 bg-violet-300/10",
    button: "border-amber-200/80 bg-gradient-to-r from-amber-200 via-yellow-300 to-amber-400 text-amber-950 shadow-amber-300/25 hover:brightness-110",
    Icon: BadgeCheck,
  },
  annual: {
    name: "Plan Anual",
    period: "año",
    description: "Pagá doce meses en un solo pago.",
    surface: "border-amber-300/45 bg-[radial-gradient(ellipse_at_top_right,#5f431f_0%,transparent_61%),linear-gradient(155deg,#332a22,#181a23)]",
    accent: "text-amber-200",
    icon: "border-amber-300/30 bg-amber-300/10",
    button: "border-amber-300 bg-amber-300 text-amber-950 shadow-amber-400/20 hover:bg-amber-200",
    Icon: Crown,
  },
} satisfies Record<PlanKey, {
  name: string;
  period: string;
  description: string;
  surface: string;
  accent: string;
  icon: string;
  button: string;
  Icon: typeof Clock;
}>;

function moneyAr(value: number) {
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: Number.isInteger(value) ? 0 : 2,
  }).format(value);
}

const planCardClass = "relative flex min-w-0 flex-col overflow-hidden rounded-[26px] border px-5 pb-6 pt-7 text-white shadow-[0_18px_45px_-26px_rgba(10,17,34,.7)] sm:px-6";

function IncludedPlanFeatures({ accent }: { accent: string }) {
  return (
    <div className="my-5 border-t border-white/10 pt-4">
      <p className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-300">Funciones incluidas</p>
      <ul className="space-y-2.5 text-sm text-slate-100">
        {PLAN_FEATURES.map((feature) => (
          <li key={feature} className="flex items-start gap-2.5">
            <Check className={cn("mt-0.5 size-4 shrink-0", accent)} strokeWidth={2.5} aria-hidden="true" />
            <span>{feature}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SubscriptionPlanCards({
  plans,
  loadingPlan,
  paymentConfigured,
  onChoosePlan,
  showFeatures = Boolean(onChoosePlan),
  demo,
}: {
  plans: SubscriptionPlans;
  loadingPlan?: PlanKey | null;
  paymentConfigured?: boolean;
  onChoosePlan?: (plan: PlanKey) => void;
  showFeatures?: boolean;
  demo?: { days: number; href: string };
}) {
  const monthlyBase = plans.monthly.amount;
  const planCards = ([plans.monthly, plans.semester, plans.annual] as const).map((plan) => {
    const months = Math.max(1, Math.round(plan.days / 30));
    const regularTotal = monthlyBase * months;
    const savings = Math.max(0, regularTotal - plan.amount);
    const discountPercent = regularTotal > 0 ? Math.round((savings / regularTotal) * 100) : 0;
    const monthlyEquivalent = plan.amount / months;

    return {
      ...plan,
      months,
      regularTotal,
      savings,
      discountPercent,
      monthlyEquivalent,
      ui: PLAN_UI[plan.planKey],
    };
  });
  return (
    <div className={cn("grid gap-5 lg:pt-4", demo ? "sm:grid-cols-2 xl:grid-cols-4" : "lg:grid-cols-3")}>
      {demo ? (
        <article className={cn(planCardClass, "border-emerald-300/45 bg-[radial-gradient(ellipse_at_top_right,#145747_0%,transparent_60%),linear-gradient(155deg,#123630,#101d25)]")}>
          <span className="grid size-11 place-items-center rounded-2xl border border-emerald-300/25 bg-emerald-300/10 text-emerald-200">
            <Rocket className="size-5" aria-hidden="true" />
          </span>
          <h4 className="mt-4 text-2xl font-black tracking-tight">Demo gratuita</h4>
          <p className="mt-1 text-sm text-slate-300">Sin tarjeta ni compromiso.</p>
          <div className="mt-6">
            <p className="text-xs text-slate-300">Precio de la prueba</p>
            <p className="mt-1.5 text-[clamp(1.9rem,2.8vw,2.6rem)] font-black leading-tight tracking-tight tabular-nums">
              {moneyAr(0)}
            </p>
          </div>
          <div className="mt-4 flex min-h-[84px] flex-col justify-center rounded-2xl border border-emerald-200/30 bg-emerald-300/10 px-4 py-3">
            <strong className="text-[1.75rem] font-black leading-tight tracking-tight text-emerald-200">{demo.days} días</strong>
            <p className="mt-1 text-xs text-slate-300">Con acceso a todas las funciones</p>
          </div>
          <IncludedPlanFeatures accent="text-emerald-200" />
          <Link href={demo.href} className="mt-auto inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-emerald-300 px-3 py-2 text-center text-sm font-bold text-emerald-950 shadow-lg shadow-emerald-500/10 transition-colors hover:bg-emerald-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-200">
            Probar gratis por {demo.days} días
          </Link>
        </article>
      ) : null}
      {planCards.map((plan) => {
        const isLoading = loadingPlan === plan.planKey;
        const isMonthly = plan.planKey === "monthly";
        const isFeatured = plan.planKey === "semester";
        const hasSavings = !isMonthly && plan.savings > 0;
        const Icon = plan.ui.Icon;

        return (
          <article
            key={plan.planKey}
            className={cn(
              planCardClass,
              plan.ui.surface,
              isFeatured && "pt-12 ring-1 ring-violet-300/45 shadow-[0_22px_54px_-20px_rgba(124,58,237,.65)] lg:-translate-y-3"
            )}
          >
            {isFeatured ? (
              <div className="absolute inset-x-0 top-0 flex justify-center">
                <span className="inline-flex items-center gap-1.5 rounded-b-2xl bg-linear-to-r from-amber-200 via-yellow-300 to-amber-400 px-5 py-1.5 text-[11px] font-black uppercase tracking-widest text-amber-950 shadow-[0_5px_22px_-6px_rgba(250,204,21,.7)]">
                  <Sparkles className="size-3.5" aria-hidden="true" />
                  Más elegido
                </span>
              </div>
            ) : null}
            <div className="flex min-h-11 items-start justify-between gap-3">
              <span className={cn("grid size-11 shrink-0 place-items-center rounded-2xl border", plan.ui.icon, plan.ui.accent)}>
                <Icon className="size-5" aria-hidden="true" />
              </span>
              {hasSavings && plan.discountPercent > 0 ? (
                <span className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-bold",
                  isFeatured ? "border-amber-200/45 bg-amber-300/15 text-amber-100" : "border-amber-200/30 bg-amber-300/10 text-amber-100"
                )}>
                  <strong className="text-base leading-none tabular-nums">{plan.discountPercent}%</strong>
                  de ahorro
                </span>
              ) : null}
            </div>
            <h4 className="mt-4 text-2xl font-black tracking-tight">{plan.ui.name}</h4>
            <p className="mt-1 text-sm text-slate-300">{plan.ui.description}</p>

            <div className="mt-6">
              {hasSavings ? (
                <p className="text-xs text-slate-300">
                  {plan.months} meses pagando mes a mes <span className="font-semibold tabular-nums text-white">{moneyAr(plan.regularTotal)}</span>
                </p>
              ) : <p className="text-xs text-slate-300">Precio del plan</p>}
              <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-0">
                <span className="text-[clamp(1.9rem,2.8vw,2.6rem)] font-black leading-tight tracking-tight tabular-nums">
                  {moneyAr(plan.amount)}
                </span>
                <span className="text-sm text-slate-300">/ {plan.ui.period}</span>
              </div>
            </div>

            <div className={cn(
              "mt-4 flex min-h-[84px] flex-col justify-center rounded-2xl border px-4 py-3",
              hasSavings
                ? "border-amber-200/35 bg-linear-to-r from-amber-300/20 to-amber-200/5"
                : "border-white/10 bg-white/[0.06]"
            )}>
              {hasSavings ? (
                <p className="flex flex-wrap items-baseline gap-x-2 text-amber-200">
                  <span className="text-xs font-black uppercase tracking-wide">Ahorrás</span>
                  <strong className="text-[1.75rem] font-black leading-tight tracking-tight tabular-nums">{moneyAr(plan.savings)}</strong>
                </p>
              ) : null}
              <p className={cn("text-xs text-slate-300", hasSavings ? "mt-1" : "text-sm")}>
                {isMonthly ? "Renovación mensual" : `Equivale a ${Number.isInteger(plan.monthlyEquivalent) ? "" : "aprox. "}${moneyAr(Math.round(plan.monthlyEquivalent))} por mes`}
              </p>
            </div>

            {showFeatures ? <IncludedPlanFeatures accent={plan.ui.accent} /> : null}
            {onChoosePlan ? (
                <Button
                  type="button"
                  disabled={isLoading}
                  onClick={() => onChoosePlan(plan.planKey)}
                  className={cn(
                    "mt-auto h-11 w-full rounded-xl text-sm font-bold shadow-lg motion-reduce:transition-none",
                    plan.ui.button
                  )}
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="mr-2 size-4 animate-spin" />
                      Procesando...
                    </>
                  ) : paymentConfigured ? (
                    `Elegir ${plan.ui.name}`
                  ) : (
                    "Ver opciones de pago"
                  )}
                </Button>
            ) : null}
          </article>
        );
      })}
    </div>
  );
}
