"use client";

import * as React from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";

import { CircleDollarSign, CreditCard, Landmark, X } from "lucide-react";

import { previewPromotion } from "@/app/app/(main)/pos/actions";
import { createMercadoPagoPosQr } from "@/app/app/(main)/pos/mp-qr-actions";
import {
  cancelMercadoPagoPosCheckout,
  getMercadoPagoPosCheckoutStatus,
} from "@/app/app/(main)/pos/mp-pending-actions";
import { PaymentMethodGlyph } from "@/app/app/(main)/pos/components/payment-method-glyph";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  buildPaymentLabelMap,
  methodButtonClass,
  sortPaymentMethods,
  type BusinessPaymentMethodRow,
  type PosPaymentMethodCode,
} from "@/lib/business-payment-methods";
import { cn } from "@/lib/utils";
import type { FiscalCustomerData, FiscalCustomerTaxCondition, FiscalTaxDetails, TaxCondition } from "@/features/billing/types";

type PaymentMethod = PosPaymentMethodCode;
type PaymentMethodOrMixed = PaymentMethod | "mixed";

// ARCA pide identificar al consumidor final en operaciones desde este importe.
const FISCAL_CONSUMER_IDENTIFICATION_THRESHOLD = 10_000_000;
const PRINT_TICKET_PREFERENCE_KEY = "pos-print-ticket-enabled";

type TicketPreviewItem = {
  line_id: string;
  product_id: string | null;
  name: string;
  quantity: number;
  unit_price: number;
};

type TicketBusinessInfo = {
  name: string;
  address: string | null;
  phone: string | null;
  cuit: string | null;
  iibb: string | null;
  activity_start_date: string | null;
  ticket_header: string | null;
  ticket_footer: string | null;
} | null;

type PosCustomerOption = {
  id: string;
  name: string;
  credit_limit: number;
  balance: number;
  /** Límite − deuda: cuánto puede sumar esta venta sin superar el límite. */
  available_to_spend: number;
};

type PosFiscalConfig = {
  isActive: boolean;
  taxCondition: TaxCondition;
  billingMode: "per_sale" | "consolidated";
  facturaAEnabled: boolean;
  documentOutputMode: "ticket" | "factura";
} | null;

type Props = {
  open: boolean;
  total: number;
  items: TicketPreviewItem[];
  business: TicketBusinessInfo;
  pending: boolean;
  defaultMethod?: PaymentMethod;
  /** Medio elegido en la pantalla principal; evita volver a pedirlo en el modal. */
  preselectedMethod?: PaymentMethodOrMixed;
  /** Todos los medios configurados (activos e inactivos); el modal usa los activos. */
  paymentMethodConfig: BusinessPaymentMethodRow[];
  /** Clientes del negocio (para venta en cuenta corriente). */
  customers?: PosCustomerOption[];
  /** Token + ID de caja configurados (RPC); si es false, no se pide QR a MP. */
  mercadoPagoQrReady?: boolean;
  fiscalConfig?: PosFiscalConfig;
  issueFiscal?: boolean;
  onClose: () => void;
  onConfirm: (p: {
    payment_method: PaymentMethodOrMixed;
    payment_details?: {
      split: Array<{ method: PaymentMethod; amount: number }>;
    };
    cash_received?: number;
    print_ticket?: boolean;
    customer_id?: string | null;
    fiscal_customer?: FiscalCustomerData | null;
    issue_fiscal?: boolean;
  }) => void;
  /** Cuando MP confirma el pago por webhook y el servidor ya registró la venta. */
  onMercadoPagoAutoPaid?: (p: {
    saleId: string;
    printTicket: boolean;
    fiscal?: {
      voucherType: number;
      posNumber: number;
      voucherNumber: number;
      cae: string;
      caeExpiresAt: string;
      qrPayload: string;
      fiscalTaxDetails?: FiscalTaxDetails;
      total?: number;
    } | null;
  }) => void;
};

function round2(n: number) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function formatMoneyAr(n: number) {
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 2,
  }).format(n);
}

function parseMoneyLoose(input: string) {
  const normalized = input.replace(",", ".").replace(/[^0-9.]/g, "");
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

function payloadInvolvesTransfer(p: {
  payment_method: PaymentMethodOrMixed;
  payment_details?: { split: Array<{ method: PaymentMethod; amount: number }> };
}): boolean {
  if (p.payment_method === "transfer") return true;
  if (p.payment_method === "mixed" && p.payment_details?.split) {
    return p.payment_details.split.some((s) => s.method === "transfer" && s.amount > 0);
  }
  return false;
}

function mercadopagoAmountInPayload(
  p: {
    payment_method: PaymentMethodOrMixed;
    payment_details?: { split: Array<{ method: PaymentMethod; amount: number }> };
  },
  saleTotal: number,
  paymentMethods: BusinessPaymentMethodRow[] = [],
  splitScale = 1
): number {
  if (p.payment_method === "mercadopago") {
    return round2(saleTotal);
  }
  if (p.payment_method === "mixed" && p.payment_details?.split) {
    const percent = Number(paymentMethods.find((row) => row.method_code === "mercadopago")?.surcharge_percent ?? 0);
    const sum = p.payment_details.split
      .filter((s) => s.method === "mercadopago")
      .reduce((acc, s) => acc + (Number(s.amount) || 0) * splitScale * (1 + percent / 100), 0);
    return round2(sum);
  }
  return 0;
}

export function PaymentModal({
  open,
  total,
  items,
  business,
  pending,
  defaultMethod = "cash",
  preselectedMethod,
  paymentMethodConfig,
  customers = [],
  mercadoPagoQrReady = false,
  fiscalConfig = null,
  issueFiscal = true,
  onClose,
  onConfirm,
  onMercadoPagoAutoPaid,
}: Props) {
  const activeSorted = React.useMemo(
    () => sortPaymentMethods(paymentMethodConfig.filter((m) => m.is_active)),
    [paymentMethodConfig]
  );
  const labelMap = React.useMemo(() => buildPaymentLabelMap(paymentMethodConfig), [paymentMethodConfig]);

  const resolveLabel = React.useCallback(
    (m: PaymentMethodOrMixed) => {
      if (m === "mixed") return "Mixto";
      return labelMap[m] ?? m;
    },
    [labelMap]
  );

  const rowFor = React.useCallback(
    (code: PaymentMethod) => paymentMethodConfig.find((x) => x.method_code === code),
    [paymentMethodConfig]
  );

  const initialSplitMethod = React.useMemo<PaymentMethod>(
    () => defaultMethod ?? (activeSorted[0]?.method_code as PaymentMethod) ?? "cash",
    [defaultMethod, activeSorted]
  );

  const [method, setMethod] = React.useState<PaymentMethod | null>(null);
  const [receivedInput, setReceivedInput] = React.useState<string>(String(total));
  const received = React.useMemo(() => parseMoneyLoose(receivedInput), [receivedInput]);
  const receivedRef = React.useRef<HTMLInputElement | null>(null);
  const confirmButtonRef = React.useRef<HTMLButtonElement | null>(null);
  const transferConfirmButtonRef = React.useRef<HTMLButtonElement | null>(null);

  const [mixed, setMixed] = React.useState(false);
  const [m1, setM1] = React.useState<PaymentMethod>(initialSplitMethod);
  const [m2, setM2] = React.useState<PaymentMethod>("card");
  const [a1Input, setA1Input] = React.useState<string>(String(total));
  const a1 = React.useMemo(() => parseMoneyLoose(a1Input), [a1Input]);
  const a2 = React.useMemo(() => round2(Math.max(0, total - a1)), [total, a1]);

  const [cashReceivedInput, setCashReceivedInput] = React.useState<string>(String(total));
  const cashReceived = React.useMemo(() => parseMoneyLoose(cashReceivedInput), [cashReceivedInput]);
  const [printTicket, setPrintTicket] = React.useState(true);
  const togglePrintTicket = React.useCallback(() => {
    setPrintTicket((current) => {
      const next = !current;
      window.localStorage.setItem(PRINT_TICKET_PREFERENCE_KEY, String(next));
      return next;
    });
  }, []);
  const [customerId, setCustomerId] = React.useState<string>("");
  const [fiscalCustomerTaxCondition, setFiscalCustomerTaxCondition] =
    React.useState<FiscalCustomerTaxCondition>("consumidor_final");
  const [fiscalCustomerName, setFiscalCustomerName] = React.useState("");
  const [fiscalCustomerDocumentType, setFiscalCustomerDocumentType] = React.useState<"dni" | "cuit">("dni");
  const [fiscalCustomerDocumentNumber, setFiscalCustomerDocumentNumber] = React.useState("");
  const [previewOpen, setPreviewOpen] = React.useState(false);
  const [pendingPayload, setPendingPayload] = React.useState<{
    payment_method: PaymentMethodOrMixed;
    payment_details?: {
      split: Array<{ method: PaymentMethod; amount: number }>;
    };
    cash_received?: number;
    issue_fiscal?: boolean;
  } | null>(null);
  const [transferConfirmOpen, setTransferConfirmOpen] = React.useState(false);
  const [mpQrLoading, setMpQrLoading] = React.useState(false);
  const [mpQrError, setMpQrError] = React.useState<string | null>(null);
  const [mpQrData, setMpQrData] = React.useState<string | null>(null);
  const [mpQrRetryTick, setMpQrRetryTick] = React.useState(0);
  const [mpExternalRef, setMpExternalRef] = React.useState<string | null>(null);
  const mpQrRequestRef = React.useRef(0);
  const mpQrStartedAttemptRef = React.useRef<number | null>(null);
  const mpAutoNotifiedRef = React.useRef(false);
  const mpAutoStartRef = React.useRef(false);
  /** Evita resetear vista previa / QR cuando total o props del padre cambian mientras el modal sigue abierto (prod: refresh, RSC). */
  const paymentModalWasOpenRef = React.useRef(false);

  const abandonMercadoPagoPending = React.useCallback(async () => {
    if (mpExternalRef) {
      await cancelMercadoPagoPosCheckout(mpExternalRef);
      setMpExternalRef(null);
    }
  }, [mpExternalRef]);

  React.useEffect(() => {
    if (!open) {
      paymentModalWasOpenRef.current = false;
      return;
    }
    if (paymentModalWasOpenRef.current) {
      return;
    }
    paymentModalWasOpenRef.current = true;
    setMethod(preselectedMethod && preselectedMethod !== "mixed" ? preselectedMethod : null);
    setReceivedInput(String(total));
    setMixed(preselectedMethod === "mixed");
    setM1(initialSplitMethod);
    setTransferConfirmOpen(false);
    setMpQrData(null);
    setMpQrError(null);
    setMpQrLoading(false);
    setMpQrRetryTick(0);
    setMpExternalRef(null);
    mpQrStartedAttemptRef.current = null;
    mpAutoNotifiedRef.current = false;
    mpAutoStartRef.current = false;
    const second =
      activeSorted.find((x) => x.method_code !== initialSplitMethod)?.method_code ??
      activeSorted.find((x) => x.method_code !== activeSorted[0]?.method_code)?.method_code ??
      initialSplitMethod;
    setM2(second);
    setA1Input(String(total));
    setCashReceivedInput(String(total));
    setPrintTicket(window.localStorage.getItem(PRINT_TICKET_PREFERENCE_KEY) !== "false");
    setCustomerId("");
    setFiscalCustomerTaxCondition("consumidor_final");
    setFiscalCustomerName("");
    setFiscalCustomerDocumentType("dni");
    setFiscalCustomerDocumentNumber("");
    setPreviewOpen(false);
    setPendingPayload(null);
  }, [open, total, activeSorted, initialSplitMethod, preselectedMethod]);

  const effectivePaymentMethod: PaymentMethodOrMixed = mixed ? "mixed" : method ?? "cash";

  const [promoPreview, setPromoPreview] = React.useState<{
    name: string;
    percent: number;
    amount: number;
    total_before: number;
    total_after: number;
  } | null>(null);
  const [promoLoading, setPromoLoading] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    if (!items.length) {
      setPromoPreview(null);
      return;
    }
    setPromoLoading(true);
    void (async () => {
      try {
        const res = await previewPromotion({
          payment_method: effectivePaymentMethod,
          items: items.map((it) => ({
            product_id: it.product_id,
            name: it.name,
            quantity: it.quantity,
            unit_price: it.unit_price,
          })),
        });
        const promo = (res as any).promotion as
          | { name: string; percent: number; amount: number; total_before: number; total_after: number }
          | null
          | undefined;
        setPromoPreview(promo && promo.amount > 0 ? promo : null);
      } catch {
        setPromoPreview(null);
      } finally {
        setPromoLoading(false);
      }
    })();
  }, [open, items, effectivePaymentMethod]);

  const promo = promoPreview;
  const baseTotal = promo?.total_before ?? total;
  const netTotal = promo?.total_after ?? total;
  const selectedAdjustmentPercent = !mixed && method ? Number(rowFor(method)?.surcharge_percent ?? 0) : 0;
  const splitScale = total > 0 ? netTotal / total : 0;
  const mixedAdjustmentAmount = mixed
    ? round2(
        (a1 * splitScale * Number(rowFor(m1)?.surcharge_percent ?? 0)) / 100 +
        (a2 * splitScale * Number(rowFor(m2)?.surcharge_percent ?? 0)) / 100
      )
    : 0;
  const priceAdjustmentAmount = mixed
    ? mixedAdjustmentAmount
    : round2((netTotal * selectedAdjustmentPercent) / 100);
  const finalTotal = round2(netTotal + priceAdjustmentAmount);
  const adjustmentLabel = priceAdjustmentAmount > 0 ? "Recargo" : "Descuento";

  React.useEffect(() => {
    if (!open) return;
    if (method === "cash") return;
    setReceivedInput(String(total));
  }, [method, open, total]);

  React.useEffect(() => {
    if (!open || mixed) return;
    if (method !== "cash") return;
    window.setTimeout(() => {
      receivedRef.current?.focus();
      receivedRef.current?.select();
    }, 0);
  }, [open, mixed, method]);

  React.useEffect(() => {
    if (!open || previewOpen || transferConfirmOpen) return;
    const onEnterToConfirm = (event: KeyboardEvent) => {
      if (event.key !== "Enter" || event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.target instanceof HTMLSelectElement) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      confirmButtonRef.current?.click();
    };
    window.addEventListener("keydown", onEnterToConfirm, { capture: true });
    return () => window.removeEventListener("keydown", onEnterToConfirm, { capture: true });
  }, [open, previewOpen, transferConfirmOpen]);

  React.useEffect(() => {
    if (!open || !transferConfirmOpen || !pendingPayload) return;
    window.setTimeout(() => transferConfirmButtonRef.current?.focus(), 0);
    const onEnterToConfirmTransfer = (event: KeyboardEvent) => {
      if (event.key !== "Enter" || event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      transferConfirmButtonRef.current?.click();
    };
    window.addEventListener("keydown", onEnterToConfirmTransfer, { capture: true });
    return () => window.removeEventListener("keydown", onEnterToConfirmTransfer, { capture: true });
  }, [open, pendingPayload, transferConfirmOpen]);

  React.useEffect(() => {
    if (!open) return;
    if (!mixed) return;
    const cashAmount = (m1 === "cash" ? a1 : 0) + (m2 === "cash" ? a2 : 0);
    setCashReceivedInput(String(cashAmount || total));
  }, [mixed, open, a1, a2, m1, m2, total]);

  React.useEffect(() => {
    if (!open || !mixed || activeSorted.length < 2) return;
    if (m2 !== m1) return;
    const other = activeSorted.find((x) => x.method_code !== m1)?.method_code;
    if (other) setM2(other as PaymentMethod);
  }, [open, mixed, m1, m2, activeSorted]);

  const riFiscalFlowEnabled = Boolean(
    issueFiscal && fiscalConfig?.isActive && fiscalConfig.taxCondition === "ri" && fiscalConfig.billingMode === "per_sale"
  );
  const facturaASelected = fiscalCustomerTaxCondition === "ri" || fiscalCustomerTaxCondition === "monotributista";
  const fiscalCustomerRequired =
    riFiscalFlowEnabled &&
    (fiscalCustomerTaxCondition !== "consumidor_final" ||
      finalTotal >= FISCAL_CONSUMER_IDENTIFICATION_THRESHOLD);
  const fiscalCustomerNameTrimmed = fiscalCustomerName.trim();
  const fiscalCustomerDocumentNumberTrimmed = fiscalCustomerDocumentNumber.trim();
  const fiscalCustomerReady =
    !fiscalCustomerRequired ||
    (fiscalCustomerNameTrimmed.length >= 3 &&
      (fiscalCustomerDocumentType === "cuit"
        ? fiscalCustomerDocumentNumberTrimmed.replace(/[^0-9]/g, "").length === 11
        : /^[0-9]{7,8}$/.test(fiscalCustomerDocumentNumberTrimmed)) &&
      (!facturaASelected || (fiscalConfig?.facturaAEnabled && fiscalCustomerDocumentType === "cuit")));
  const fiscalCustomerPayload = React.useMemo<FiscalCustomerData | null>(() => {
    if (!fiscalCustomerRequired) return null;
    if (!fiscalCustomerReady) return null;
    return {
      taxCondition: fiscalCustomerTaxCondition,
      documentType: fiscalCustomerDocumentType,
      documentNumber: fiscalCustomerDocumentNumberTrimmed,
      name: fiscalCustomerNameTrimmed,
    };
  }, [
    fiscalCustomerDocumentNumberTrimmed,
    fiscalCustomerDocumentType,
    fiscalCustomerNameTrimmed,
    fiscalCustomerReady,
    fiscalCustomerRequired,
    fiscalCustomerTaxCondition,
  ]);

  const mpCartFingerprint = React.useMemo(
    () =>
      `${total}|${items.map((it) => `${it.line_id}:${it.quantity}:${it.unit_price}`).join(",")}`,
    [items, total]
  );

  React.useEffect(() => {
    if (!open || !previewOpen || !pendingPayload) {
      return;
    }
    const amt = mercadopagoAmountInPayload(pendingPayload, finalTotal, paymentMethodConfig, splitScale);
    if (!mercadoPagoQrReady || amt <= 0) {
      setMpQrLoading(false);
      setMpQrData(null);
      setMpQrError(null);
      return;
    }
    // Props como `items`, promociones o configuración pueden cambiar de identidad
    // mientras la vista previa está abierta. Una misma tentativa debe publicar una
    // sola orden en el QR fijo; el botón Reintentar incrementa mpQrRetryTick.
    if (mpQrStartedAttemptRef.current === mpQrRetryTick) {
      return;
    }
    mpQrStartedAttemptRef.current = mpQrRetryTick;
    const rid = ++mpQrRequestRef.current;
    setMpQrLoading(true);
    setMpQrError(null);
    setMpQrData(null);
    const desc =
      items.length === 1
        ? String(items[0].name).slice(0, 150)
        : `Venta (${items.length} ítems)`;
    setMpExternalRef(null);
    void createMercadoPagoPosQr({
      amountArs: amt,
      description: desc,
      items: items.map((it) => ({
        product_id: it.product_id,
        name: it.name,
        quantity: it.quantity,
        unit_price: it.unit_price,
      })),
      payment_method: pendingPayload.payment_method,
      payment_details: {
        ...(pendingPayload.payment_details ?? {}),
        ...(pendingPayload.cash_received != null
          ? { cash_received: pendingPayload.cash_received }
          : {}),
      },
      issue_fiscal: pendingPayload.issue_fiscal !== false,
      fiscal_customer: fiscalCustomerPayload,
    }).then((res) => {
      if (rid !== mpQrRequestRef.current) return;
      setMpQrLoading(false);
      if (res && typeof res === "object" && "error" in res && res.error) {
        setMpQrError(String(res.error));
        return;
      }
      if (res && typeof res === "object" && "order_id" in res) {
        setMpQrData("static");
        const ext = (res as { external_reference?: string }).external_reference;
        if (typeof ext === "string" && ext.length > 0) {
          setMpExternalRef(ext);
        }
      }
    });
  }, [open, previewOpen, pendingPayload, mercadoPagoQrReady, finalTotal, paymentMethodConfig, splitScale, mpCartFingerprint, mpQrRetryTick, fiscalCustomerPayload]);

  const change = React.useMemo(() => {
    if (!mixed) {
      if (method !== "cash") return 0;
      return round2(Math.max(0, received - total));
    }
    const cashAmount = (m1 === "cash" ? a1 : 0) + (m2 === "cash" ? a2 : 0);
    return round2(Math.max(0, cashReceived - cashAmount));
  }, [received, total, method, mixed, a1, a2, m1, m2, cashReceived]);

  const splitDiff = React.useMemo(() => {
    if (!mixed) return 0;
    return round2(a1 + a2 - total);
  }, [mixed, a1, a2, total]);

  const amountExceedsTotal = React.useMemo(() => {
    if (!mixed) return false;
    return a1 > total;
  }, [mixed, a1, total]);

  const mpAmountPreview = React.useMemo(() => {
    if (!pendingPayload) return 0;
    return mercadopagoAmountInPayload(pendingPayload, finalTotal, paymentMethodConfig, splitScale);
  }, [pendingPayload, finalTotal, paymentMethodConfig, splitScale]);

  React.useEffect(() => {
    if (!open || !previewOpen || !mpExternalRef || !mercadoPagoQrReady || mpAmountPreview <= 0) {
      return;
    }
    if (!onMercadoPagoAutoPaid) return;

    const tick = async () => {
      if (mpAutoNotifiedRef.current) return;
      const res = await getMercadoPagoPosCheckoutStatus(mpExternalRef);
      if (res && typeof res === "object" && "error" in res && res.error) return;
      if (res && "status" in res && res.status === "paid" && "saleId" in res && res.saleId) {
        mpAutoNotifiedRef.current = true;
        onMercadoPagoAutoPaid({
          saleId: res.saleId,
          printTicket,
          fiscal:
            "fiscal" in res
              ? (res.fiscal as {
                  voucherType: number;
                  posNumber: number;
                  voucherNumber: number;
                  cae: string;
                  caeExpiresAt: string;
                  qrPayload: string;
                  fiscalTaxDetails?: FiscalTaxDetails;
                  total?: number;
                } | null)
              : null,
        });
      }
    };

    void tick();
    const id = window.setInterval(() => void tick(), 2000);
    return () => window.clearInterval(id);
  }, [
    open,
    previewOpen,
    mpExternalRef,
    mercadoPagoQrReady,
    mpAmountPreview,
    onMercadoPagoAutoPaid,
    printTicket,
  ]);

  const mpQrFlowActive = mercadoPagoQrReady && mpAmountPreview > 0 && Boolean(mpExternalRef);

  const selectedCc = React.useMemo(
    () => customers.find((c) => c.id === customerId),
    [customers, customerId]
  );

  const mixedIncludesCc = mixed && (m1 === "cuenta_corriente" || m2 === "cuenta_corriente");
  const ccAmount = React.useMemo(() => {
    if (mixed) {
      return round2((m1 === "cuenta_corriente" ? a1 : 0) + (m2 === "cuenta_corriente" ? a2 : 0));
    }
    return method === "cuenta_corriente" ? round2(total) : 0;
  }, [mixed, m1, m2, a1, a2, method, total]);
  const ccCustomerRequired = (!mixed && method === "cuenta_corriente") || mixedIncludesCc;

  const ccFirstScreenDisabled = React.useMemo(() => {
    if (!ccCustomerRequired) return false;
    if (!customerId || customers.length === 0) return true;
    if (!selectedCc) return true;
    if (selectedCc.credit_limit <= 0) return true;
    if (ccAmount > selectedCc.available_to_spend + 0.009) return true;
    return false;
  }, [ccAmount, ccCustomerRequired, customerId, customers.length, selectedCc]);

  const payloadUsesCuentaCorriente = React.useCallback(
    (payload: {
      payment_method: PaymentMethodOrMixed;
      payment_details?: {
        split: Array<{ method: PaymentMethod; amount: number }>;
      };
    }) => {
      if (payload.payment_method === "cuenta_corriente") return true;
      return payload.payment_details?.split.some((part) => part.method === "cuenta_corriente" && part.amount > 0) ?? false;
    },
    []
  );

  React.useEffect(() => {
    if (!open || preselectedMethod !== "mercadopago" || !mercadoPagoQrReady) return;
    if (mpAutoStartRef.current || previewOpen || pendingPayload) return;
    if (riFiscalFlowEnabled || !fiscalCustomerReady) return;

    mpAutoStartRef.current = true;
    const id = window.setTimeout(() => {
      setPendingPayload({ payment_method: "mercadopago", issue_fiscal: issueFiscal });
      setPreviewOpen(true);
    }, 0);
    return () => window.clearTimeout(id);
  }, [
    fiscalCustomerReady,
    mercadoPagoQrReady,
    issueFiscal,
    open,
    pendingPayload,
    preselectedMethod,
    previewOpen,
    riFiscalFlowEnabled,
  ]);

  React.useEffect(() => {
    if (open) return;
    const ref = mpExternalRef;
    if (!ref) return;
    void cancelMercadoPagoPosCheckout(ref);
    setMpExternalRef(null);
  }, [open, mpExternalRef]);

  return (
    <>
      <AnimatePresence>
        {open ? (
        <motion.div
          data-payment-flow-modal
          className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-[#030817]/75 p-2 backdrop-blur-md sm:p-4"
          role="dialog"
          aria-modal="true"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            className="my-auto flex max-h-[calc(100dvh-1rem)] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-blue-300/20 bg-[#101a2e] text-[#eaf2ff] shadow-[0_30px_90px_-28px_rgba(37,99,235,.65)] [--background:#0b1220] [--card:#101a2e] [--foreground:#eaf2ff] [--muted-foreground:#94a3b8] [--pos-surface:#101a2e] [--pos-surface-2:#17243a] [--pos-border:rgba(96,165,250,.24)]"
            initial={{ y: 16, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 16, opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.18 }}
          >
            <div className="flex shrink-0 items-center justify-between border-b border-blue-300/15 bg-[radial-gradient(circle_at_15%_0%,rgba(59,130,246,.24),transparent_42%),linear-gradient(135deg,#152744,#111a2e)] px-4 py-3 sm:px-5 sm:py-4">
              <div className="flex items-center gap-3">
                <span className="flex size-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-violet-600 text-white shadow-lg shadow-blue-950/40"><CreditCard className="size-5" /></span>
                <div>
                  <div className="text-base font-bold tracking-tight text-white">Confirmar cobro</div>
                  <div className="text-xs text-blue-200/70">Revisá el total y finalizá la venta</div>
                </div>
              </div>
              <Button type="button" variant="ghost" size="icon" onClick={onClose}>
                <X className="size-4" />
              </Button>
            </div>

            <div className="flex min-h-0 flex-1 flex-col">
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3 sm:px-5 sm:py-4">
                <div className="relative overflow-hidden rounded-2xl border border-emerald-400/25 bg-[radial-gradient(circle_at_50%_120%,rgba(57,255,20,.18),transparent_52%),linear-gradient(135deg,#0b1712,#10251b)] p-4 shadow-inner">
                  <div aria-hidden="true" className="absolute -right-8 -top-10 size-24 rounded-full border border-[#39ff14]/20" />
                  <div className="relative text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-300">Total a cobrar</div>
                  <div className="relative mt-0.5 text-4xl font-black tracking-tight text-[#57ff35] drop-shadow-[0_0_14px_rgba(57,255,20,.55)]">
                    ${finalTotal.toFixed(2)}
                  </div>
                  {promo ? (
                    <div className="mt-1 space-y-0.5 text-xs">
                      <div className="flex items-center justify-between text-muted-foreground">
                        <span>Subtotal</span>
                        <span>${baseTotal.toFixed(2)}</span>
                      </div>
                      <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400">
                        <span>Promo: {promo.name} ({promo.percent.toFixed(1)}%)</span>
                        <span>−${promo.amount.toFixed(2)}</span>
                      </div>
                    </div>
                  ) : null}
                  {priceAdjustmentAmount !== 0 ? (
                    <div className={cn("mt-1 flex items-center justify-between text-xs", priceAdjustmentAmount > 0 ? "text-amber-600 dark:text-amber-400" : "text-emerald-600 dark:text-emerald-400")}>
                      <span>{adjustmentLabel} {mixed ? "por medios de pago" : resolveLabel(method ?? "cash")} {!mixed ? `(${Math.abs(selectedAdjustmentPercent).toFixed(2).replace(/\.00$/, "")}%)` : ""}</span>
                      <span>{priceAdjustmentAmount > 0 ? "+" : "−"}${Math.abs(priceAdjustmentAmount).toFixed(2)}</span>
                    </div>
                  ) : null}
                  {promoLoading ? (
                    <div className="mt-1 text-[10px] text-muted-foreground">Calculando promociones…</div>
                  ) : null}
                </div>

                <div className="mt-3 rounded-2xl border border-blue-300/15 bg-[#17243a]/80 p-2.5 shadow-inner sm:p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
                        Vista previa del ticket
                      </div>
                      <div className="text-[10px] text-muted-foreground">Así se verá el detalle impreso</div>
                    </div>
                    <span className="rounded-full border border-blue-300/15 bg-[#0b1220] px-2 py-1 text-[9px] font-semibold uppercase tracking-wide text-blue-200/70">
                      {printTicket ? "Impresión activa" : "Solo vista previa"}
                    </span>
                  </div>
                  <div className="mx-auto max-w-sm rounded-lg border bg-white px-3 py-2.5 font-mono text-[10px] text-black shadow-sm sm:px-4 sm:py-3 sm:text-[11px]">
                    <div className="text-center">
                      <div className="font-bold">{business?.name ?? "Mi Negocio"}</div>
                      {business?.address ? <div>{business.address}</div> : null}
                      {business?.phone ? <div>Tel: {business.phone}</div> : null}
                      {business?.ticket_header ? <div className="mt-1">{business.ticket_header}</div> : null}
                    </div>
                    <div className="my-2 border-b border-dashed border-black/50" />
                    <div className="max-h-40 space-y-1 overflow-y-auto pr-1">
                      {items.map((item) => (
                        <div key={item.line_id} className="flex items-start justify-between gap-3">
                          <span className="min-w-0 flex-1 break-words">{item.name} x{item.quantity}</span>
                          <span className="shrink-0">${round2(item.quantity * item.unit_price).toFixed(2)}</span>
                        </div>
                      ))}
                    </div>
                    <div className="my-2 border-b border-dashed border-black/50" />
                    {promo ? (
                      <>
                        <div className="flex justify-between gap-3">
                          <span>Subtotal</span>
                          <span>${baseTotal.toFixed(2)}</span>
                        </div>
                        <div className="flex justify-between gap-3">
                          <span>Promo {promo.name}</span>
                          <span>-${promo.amount.toFixed(2)}</span>
                        </div>
                      </>
                    ) : null}
                    {priceAdjustmentAmount !== 0 ? (
                      <div className="flex justify-between gap-3">
                        <span>{adjustmentLabel} por medio de pago</span>
                        <span>{priceAdjustmentAmount > 0 ? "+" : "−"}${Math.abs(priceAdjustmentAmount).toFixed(2)}</span>
                      </div>
                    ) : null}
                    <div className="mt-1 flex justify-between gap-3 border-t border-dashed border-black/50 pt-1 text-sm font-bold">
                      <span>TOTAL</span>
                      <span>${finalTotal.toFixed(2)}</span>
                    </div>
                    <div className="mt-1 flex justify-between gap-3">
                      <span>Pago</span>
                      <span>{resolveLabel(effectivePaymentMethod)}</span>
                    </div>
                  {fiscalConfig?.isActive && issueFiscal ? (
                    <div className="mt-2 border-t border-dashed border-black/50 pt-2 text-center">
                      <div className="font-bold">
                        {riFiscalFlowEnabled
                          ? facturaASelected ? "Factura A" : "Factura B"
                          : fiscalConfig.documentOutputMode === "factura" ? "Factura electrónica" : "Comprobante fiscal electrónico"}
                      </div>
                      <div>CAE y QR fiscal ARCA</div>
                      <div className="text-[9px]">Se emiten al confirmar el cobro</div>
                    </div>
                  ) : fiscalConfig?.isActive ? (
                    <div className="mt-2 border-t border-dashed border-black/50 pt-2 text-center font-bold">
                      Ticket no fiscal
                    </div>
                  ) : null}
                    {!mixed && method === "cash" ? (
                      <>
                        <div className="mt-1 flex justify-between gap-3">
                          <span>Recibido</span>
                          <span>${received.toFixed(2)}</span>
                        </div>
                        <div className="flex justify-between gap-3 font-bold">
                          <span>Vuelto</span>
                          <span>${change.toFixed(2)}</span>
                        </div>
                      </>
                    ) : null}
                    {business?.ticket_footer ? <div className="mt-3 text-center font-bold">{business.ticket_footer}</div> : null}
                    <div className="mt-2 text-center">Gracias por su compra</div>
                  </div>
                </div>

                <div className="mt-3 grid gap-2.5">
                  {!preselectedMethod ? (
                  <div className="flex items-center justify-between rounded-xl border bg-background px-4 py-2.5">
                    <div>
                      <div className="text-sm font-medium">Pago mixto</div>
                      <div className="text-[11px] text-muted-foreground">Permite 2 medios con montos</div>
                    </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={mixed}
                    disabled={activeSorted.length < 2}
                    onClick={() => {
                      setMixed((v) => {
                        const next = !v;
                        if (next && activeSorted.length >= 2) {
                          setM1(activeSorted[0]!.method_code as PaymentMethod);
                          setM2(activeSorted[1]!.method_code as PaymentMethod);
                        }
                        return next;
                      });
                    }}
                    className={
                      "relative h-7 w-12 rounded-full border transition " +
                      (mixed
                        ? "border-[var(--pos-accent)] bg-[var(--pos-accent)]"
                        : "border-[var(--pos-border)] bg-[var(--pos-surface-2)]")
                    }
                  >
                    <span
                      className={
                        "absolute top-0.5 size-6 rounded-full bg-white transition " +
                        (mixed ? "left-[calc(100%-1.625rem)]" : "left-0.5")
                      }
                    />
                  </button>
                </div>
                  ) : null}

                {mixed ? (
                  <div className="grid gap-3 rounded-xl border bg-background p-4">
                    <div className="grid gap-2.5 md:grid-cols-2">
                      <div className="grid gap-1.5">
                        <Label htmlFor="m1" className="text-xs">Medio 1</Label>
                        <div className="relative">
                          <div className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted-foreground">
                            <PaymentMethodGlyph
                              iconKey={rowFor(m1)?.icon_key ?? "banknote"}
                              iconUrl={rowFor(m1)?.icon_url}
                              className="size-3.5"
                              imgClassName="size-3.5"
                            />
                          </div>
                          <select
                            id="m1"
                            value={m1}
                            onChange={(e) => setM1(e.target.value as PaymentMethod)}
                            className="h-10 w-full rounded-lg border border-input bg-transparent pl-9 pr-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
                          >
                            {activeSorted.map((r) => (
                              <option key={r.method_code} value={r.method_code}>
                                {r.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="grid gap-1.5">
                        <Label htmlFor="a1" className="text-xs">Monto 1</Label>
                        <Input
                          id="a1"
                          type="number"
                          inputMode="decimal"
                          step="0.01"
                          value={a1Input}
                          onChange={(e) => setA1Input(e.target.value)}
                          className="h-10 text-base font-semibold"
                        />
                      </div>
                    </div>

                    <div className="grid gap-2.5 md:grid-cols-2">
                      <div className="grid gap-1.5">
                        <Label htmlFor="m2" className="text-xs">Medio 2</Label>
                        <div className="relative">
                          <div className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted-foreground">
                            <PaymentMethodGlyph
                              iconKey={rowFor(m2)?.icon_key ?? "banknote"}
                              iconUrl={rowFor(m2)?.icon_url}
                              className="size-3.5"
                              imgClassName="size-3.5"
                            />
                          </div>
                          <select
                            id="m2"
                            value={m2}
                            onChange={(e) => setM2(e.target.value as PaymentMethod)}
                            className="h-10 w-full rounded-lg border border-input bg-transparent pl-9 pr-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
                          >
                            {activeSorted.map((r) => (
                              <option key={r.method_code} value={r.method_code}>
                                {r.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="grid gap-1.5">
                        <Label htmlFor="a2" className="text-xs">Monto 2</Label>
                        <Input
                          id="a2"
                          type="number"
                          inputMode="decimal"
                          step="0.01"
                          value={String(a2)}
                          readOnly
                          className="h-10 text-base font-semibold bg-muted/30"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-sm">
                      <div className="text-muted-foreground">Diferencia</div>
                      <div className={splitDiff === 0 ? "text-emerald-400" : "text-[var(--pos-amber)]"}>
                        {splitDiff === 0 ? "OK" : `${splitDiff > 0 ? "+" : ""}${splitDiff}`}
                      </div>
                    </div>

                    {amountExceedsTotal ? (
                      <div className="text-sm text-destructive">
                        El monto 1 no puede ser mayor al total.
                      </div>
                    ) : null}

                    {(m1 === "cash" && a1 > 0) || (m2 === "cash" && a2 > 0) ? (
                      <div className="grid gap-1.5">
                        <Label htmlFor="cash_received" className="text-xs font-semibold text-[color-mix(in_oklab,var(--pos-accent)_80%,black)]">Recibido en efectivo</Label>
                        <Input
                          id="cash_received"
                          type="number"
                          inputMode="decimal"
                          step="0.01"
                          value={cashReceivedInput}
                          onChange={(e) => setCashReceivedInput(e.target.value)}
                          className="h-10 text-base font-bold border-[var(--pos-accent)] shadow-[0_0_8px_var(--pos-glow)] focus-visible:ring-[var(--pos-glow)]"
                        />
                      </div>
                    ) : null}
                  </div>
                ) : method === "cash" ? (
                <div className="grid gap-2">
                  <Label htmlFor="received">Monto recibido</Label>
                  <Input
                    id="received"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    ref={receivedRef}
                    value={receivedInput}
                    onChange={(e) => setReceivedInput(e.target.value)}
                    className="h-12 text-lg"
                    disabled={method !== "cash"}
                  />
                </div>
                ) : null}

                  <div className="flex items-center justify-between rounded-xl border bg-background px-4 py-2.5">
                    <div className="text-xs font-medium text-muted-foreground uppercase tracking-widest">Vuelto</div>
                    <div className="text-2xl font-bold text-[var(--pos-amber)] tracking-tight">${change}</div>
                  </div>

                  <div className="flex items-center justify-between rounded-xl border bg-background px-4 py-2.5">
                    <div>
                      <div className="text-sm font-medium">Imprimir ticket</div>
                      <div className="text-[10px] text-muted-foreground">Vista previa antes de confirmar</div>
                    </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={printTicket}
                    onClick={togglePrintTicket}
                    className={
                      "relative h-7 w-12 rounded-full border transition " +
                      (printTicket
                        ? "border-[var(--pos-accent)] bg-[var(--pos-accent)]"
                        : "border-[var(--pos-border)] bg-[var(--pos-surface-2)]")
                    }
                  >
                    <span
                      className={
                        "absolute top-0.5 size-6 rounded-full bg-white transition " +
                        (printTicket ? "left-[calc(100%-1.625rem)]" : "left-0.5")
                      }
                    />
                  </button>
                </div>

                {ccCustomerRequired ? (
                  <div className="grid gap-2 rounded-xl border border-slate-500/30 bg-slate-500/5 p-4">
                    <Label htmlFor="pos-cc-customer" className="text-xs font-semibold">
                      Cliente para cuenta corriente (obligatorio)
                    </Label>
                    <select
                      id="pos-cc-customer"
                      value={customerId}
                      onChange={(e) => setCustomerId(e.target.value)}
                      className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
                    >
                      <option value="">Elegí un cliente</option>
                      {customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                    {customers.length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        No hay clientes cargados. Creá uno en la sección Clientes.
                      </p>
                    ) : null}
                    {selectedCc ? (
                      <div className="mt-3 space-y-1.5 rounded-lg border border-slate-500/25 bg-background/90 p-3 text-xs">
                        <div className="flex justify-between gap-2">
                          <span className="text-muted-foreground">Límite de crédito</span>
                          <span className="tabular-nums font-medium">{formatMoneyAr(selectedCc.credit_limit)}</span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="text-muted-foreground">Deuda actual</span>
                          <span className="tabular-nums font-medium text-amber-600 dark:text-amber-400">
                            {formatMoneyAr(selectedCc.balance)}
                          </span>
                        </div>
                        <div className="flex justify-between gap-2 border-t border-slate-500/20 pt-2">
                          <span className="font-semibold text-foreground">Disponible para gastar</span>
                          <span
                            className={cn(
                              "tabular-nums font-bold",
                              selectedCc.available_to_spend <= 0.01
                                ? "text-destructive"
                                : "text-emerald-600 dark:text-emerald-400"
                            )}
                          >
                            {formatMoneyAr(selectedCc.available_to_spend)}
                          </span>
                        </div>
                        {selectedCc.credit_limit <= 0 ? (
                          <p className="text-[11px] leading-snug text-destructive">
                            Sin límite de crédito: asigná un límite en Clientes para poder vender en cuenta corriente.
                          </p>
                        ) : null}
                        {selectedCc.credit_limit > 0 && ccAmount > selectedCc.available_to_spend + 0.009 ? (
                          <p className="text-[11px] leading-snug text-destructive">
                            El tramo en cuenta corriente ({formatMoneyAr(ccAmount)}) supera lo disponible ({formatMoneyAr(selectedCc.available_to_spend)}). Reducí ese monto o cobrá parte de la deuda primero.
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {riFiscalFlowEnabled ? (
                  <div className="grid gap-3 rounded-xl border border-blue-300/20 bg-[#121f35] p-3 sm:p-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold uppercase tracking-[0.16em] text-cyan-200">
                          Datos fiscales
                        </div>
                        <p className="mt-1 text-xs leading-snug text-slate-400">
                          Datos del receptor para el comprobante fiscal.
                        </p>
                      </div>

                    </div>

                    <div className="grid gap-1.5">
                      <Label htmlFor="fiscal-voucher-letter" className="text-xs font-semibold">
                        Comprobante a emitir
                      </Label>
                      <select
                        id="fiscal-voucher-letter"
                        value={facturaASelected ? "A" : "B"}
                        onChange={(e) => {
                          const isA = e.target.value === "A";
                          setFiscalCustomerTaxCondition(isA ? "ri" : "consumidor_final");
                          setFiscalCustomerDocumentType(isA ? "cuit" : "dni");
                          setFiscalCustomerName("");
                          setFiscalCustomerDocumentNumber("");
                        }}
                        className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
                      >
                        <option value="B">Factura B</option>
                        <option value="A" disabled={!fiscalConfig?.facturaAEnabled}>
                          Factura A{fiscalConfig?.facturaAEnabled ? "" : " (no habilitada en este punto de venta)"}
                        </option>
                      </select>
                    </div>

                    <div className="grid gap-1.5">
                      <Label htmlFor="fiscal-tax-condition" className="text-xs font-semibold">
                        Condicion del cliente
                      </Label>
                      <select
                        id="fiscal-tax-condition"
                        value={fiscalCustomerTaxCondition}
                        onChange={(e) => {
                          const next = e.target.value as FiscalCustomerTaxCondition;
                          setFiscalCustomerTaxCondition(next);
                          setFiscalCustomerDocumentType(next === "consumidor_final" ? "dni" : "cuit");
                        }}
                        className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
                      >
                        {facturaASelected ? (
                          <>
                            <option value="ri">Responsable inscripto</option>
                            <option value="monotributista">Monotributista</option>
                          </>
                        ) : (
                          <>
                            <option value="consumidor_final">Consumidor final</option>
                            <option value="exento">Exento</option>
                          </>
                        )}
                      </select>
                    </div>

                    <div className="grid gap-3 lg:grid-cols-2">
                      <div className="grid gap-1.5">
                        <Label htmlFor="fiscal-name" className="text-xs font-semibold">
                          Nombre o razon social
                        </Label>
                        <Input
                          id="fiscal-name"
                          value={fiscalCustomerName}
                          onChange={(e) => setFiscalCustomerName(e.target.value)}
                          placeholder="Ej: Juan Perez o ACME SA"
                          className="h-10 min-w-0"
                        />
                      </div>

                      <div className="grid gap-1.5">
                        <Label htmlFor="fiscal-document-type" className="text-xs font-semibold">
                          Documento
                        </Label>
                        <div className="grid min-w-0 grid-cols-[88px_minmax(0,1fr)] gap-2 sm:grid-cols-[120px_minmax(0,1fr)]">
                          <select
                            id="fiscal-document-type"
                            value={fiscalCustomerDocumentType}
                            onChange={(e) => setFiscalCustomerDocumentType(e.target.value as "dni" | "cuit")}
                            className="h-10 rounded-lg border border-input bg-background px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 sm:px-3"
                          >
                            {fiscalCustomerTaxCondition === "consumidor_final" && <option value="dni">DNI</option>}
                            <option value="cuit">CUIT</option>
                          </select>
                          <Input
                            value={fiscalCustomerDocumentNumber}
                            onChange={(e) => setFiscalCustomerDocumentNumber(e.target.value)}
                            placeholder={fiscalCustomerDocumentType === "cuit" ? "20XXXXXXXXX" : "30111222"}
                            className="h-10 min-w-0"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="rounded-lg border border-slate-700 bg-[#0b1220] px-3 py-2 text-[11px] leading-relaxed text-slate-400">
                      {facturaASelected
                        ? "Ingresá la razón social y el CUIT del receptor para emitir la Factura A."
                        : "La Factura B corresponde a consumidores finales y clientes exentos."}
                    </div>
                  </div>
                ) : null}

                {!preselectedMethod ? <div className="grid gap-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Elegí el medio de pago</div>
                  <div
                    className={cn(
                      "grid gap-2",
                      activeSorted.length >= 4
                        ? "grid-cols-2 sm:grid-cols-4"
                        : activeSorted.length === 3
                          ? "grid-cols-3"
                          : "grid-cols-2"
                    )}
                  >
                    {activeSorted.map((r) => (
                      <Button
                        key={r.method_code}
                        type="button"
                        variant="outline"
                        className={cn(methodButtonClass(r.method_code as PaymentMethod, method === r.method_code))}
                        aria-pressed={!mixed && method === r.method_code}
                        onClick={() => {
                          setMixed(false);
                          setMethod(r.method_code as PaymentMethod);
                        }}
                      >
                        <PaymentMethodGlyph iconKey={r.icon_key} iconUrl={r.icon_url} />
                        <span className="line-clamp-2 text-center leading-tight">{r.label}</span>
                      </Button>
                    ))}
                  </div>
                </div> : null}

                </div>
              </div>

              <div className="shrink-0 border-t border-blue-300/15 bg-[#0b1220]/95 p-3 pb-[max(.75rem,env(safe-area-inset-bottom))] backdrop-blur-sm sm:p-4">
                <Button
                  ref={confirmButtonRef}
                  type="button"
                  className="h-13 w-full rounded-xl bg-gradient-to-r from-blue-600 via-blue-500 to-violet-600 text-base font-extrabold text-white shadow-[0_12px_30px_-12px_rgba(59,130,246,.9)] transition-all hover:brightness-110 active:scale-[0.98]"
                  disabled={
                    pending ||
                    (mixed ? splitDiff !== 0 || amountExceedsTotal : false) ||
                    (!mixed && !method) ||
                    (ccCustomerRequired && ccFirstScreenDisabled) ||
                    !fiscalCustomerReady
                  }
                  onClick={() => {
                    let nextPayload: {
                      payment_method: PaymentMethodOrMixed;
                      payment_details?: {
                        split: Array<{ method: PaymentMethod; amount: number }>;
                      };
                      cash_received?: number;
                      issue_fiscal?: boolean;
                    };
                    if (!mixed) {
                      if (!method) return;
                      nextPayload = {
                        payment_method: method,
                        cash_received: method === "cash" ? received : undefined,
                        issue_fiscal: issueFiscal,
                      };
                    } else {
                      nextPayload = {
                        payment_method: "mixed",
                        payment_details: {
                          split: [
                            { method: m1, amount: round2(a1) },
                            { method: m2, amount: round2(a2) },
                          ],
                        },
                        cash_received: (m1 === "cash" && a1 > 0) || (m2 === "cash" && a2 > 0) ? cashReceived : undefined,
                        issue_fiscal: issueFiscal,
                      };
                    }

                    setPendingPayload(nextPayload);
                    if (payloadInvolvesTransfer(nextPayload)) {
                      setTransferConfirmOpen(true);
                      return;
                    }
                    const needsMercadoPagoWaitingScreen =
                      mercadoPagoQrReady &&
                      mercadopagoAmountInPayload(nextPayload, finalTotal, paymentMethodConfig, splitScale) > 0;
                    if (needsMercadoPagoWaitingScreen) {
                      setPreviewOpen(true);
                      return;
                    }
                    onConfirm({
                      ...nextPayload,
                      print_ticket: printTicket,
                      customer_id: payloadUsesCuentaCorriente(nextPayload) ? customerId || null : null,
                      fiscal_customer: fiscalCustomerPayload,
                    });
                  }}
                >
                  {pending ? "Procesando..." : "CONFIRMAR COBRO (ENTER)"}
                </Button>
              </div>
            </div>
          </motion.div>
        </motion.div>
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {open && previewOpen && pendingPayload ? (
          <motion.div
            data-payment-flow-modal
            className="fixed inset-0 z-[110] flex items-center justify-center bg-black/70 p-2 backdrop-blur-sm sm:p-4"
            role="dialog"
            aria-modal="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) {
                setTransferConfirmOpen(false);
                void abandonMercadoPagoPending();
                setPreviewOpen(false);
              }
            }}
          >
            <motion.div
              className="flex max-h-[calc(100dvh-1rem)] w-full max-w-md flex-col overflow-hidden rounded-2xl border bg-card shadow-xl sm:max-h-[calc(100dvh-2rem)]"
              initial={{ y: 14, opacity: 0, scale: 0.98 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 14, opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.18 }}
            >
              <div className="flex shrink-0 items-center justify-between border-b px-4 py-3 sm:px-5 sm:py-4">
                <div>
                  <div className="text-sm font-semibold tracking-tight">Vista previa del ticket</div>
                  <div className="text-xs text-muted-foreground">Confirmá si querés imprimir</div>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => {
                    setTransferConfirmOpen(false);
                    void abandonMercadoPagoPending();
                    setPreviewOpen(false);
                  }}
                >
                  <X className="size-4" />
                </Button>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 sm:p-5">
                <div className="max-h-[min(48dvh,420px)] overflow-auto rounded-xl border bg-background p-3 text-center font-mono text-xs sm:p-4">
                  <div className="font-bold">{business?.name ?? "Mi Negocio"}</div>
                  {business?.address ? <div>{business.address}</div> : null}
                  {business?.phone ? <div>Tel: {business.phone}</div> : null}
                  {business?.cuit ? <div>CUIT: {business.cuit}</div> : null}
                  {business?.ticket_header ? <div className="mt-1">{business.ticket_header}</div> : null}
                  <div className="my-2 border-b border-dashed" />
                  <div className="space-y-1 text-left">
                    {items.map((it) => {
                      const subtotal = round2(it.quantity * it.unit_price);
                      return (
                        <div key={it.line_id} className="flex items-center justify-between gap-2">
                          <div className="truncate">
                            {it.name} x{it.quantity}
                          </div>
                          <div>${subtotal.toFixed(2)}</div>
                        </div>
                      );
                    })}
                  </div>
                  <div className="my-2 border-b border-dashed" />
                  {promo ? (
                    <>
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>Subtotal</span>
                        <span>${baseTotal.toFixed(2)}</span>
                      </div>
                      <div className="flex items-center justify-between text-xs text-emerald-600 dark:text-emerald-400">
                        <span>Promo: {promo.name} ({promo.percent.toFixed(1)}%)</span>
                        <span>−${promo.amount.toFixed(2)}</span>
                      </div>
                      <div className="my-1 border-b border-dashed" />
                    </>
                  ) : null}
                  {priceAdjustmentAmount !== 0 ? (
                    <>
                      <div className={cn("flex items-center justify-between text-xs", priceAdjustmentAmount > 0 ? "text-amber-600 dark:text-amber-400" : "text-emerald-600 dark:text-emerald-400")}>
                        <span>{adjustmentLabel} por medio de pago</span>
                        <span>{priceAdjustmentAmount > 0 ? "+" : "−"}${Math.abs(priceAdjustmentAmount).toFixed(2)}</span>
                      </div>
                      <div className="my-1 border-b border-dashed" />
                    </>
                  ) : null}
                  <div className="flex items-center justify-between font-bold">
                    <span>Total</span>
                    <span>${finalTotal.toFixed(2)}</span>
                  </div>
                  <div className="mt-1 flex items-center justify-between">
                    <span>Pago</span>
                    <span>{resolveLabel(pendingPayload.payment_method)}</span>
                  </div>
                  {payloadUsesCuentaCorriente(pendingPayload) && customerId ? (
                    <>
                      <div className="mt-1 flex items-center justify-between text-left">
                        <span>Cliente</span>
                        <span className="max-w-[55%] truncate text-right font-medium">
                          {customers.find((c) => c.id === customerId)?.name ?? ""}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between text-left">
                        <span>Monto en cuenta corriente</span>
                        <span className="font-medium">{formatMoneyAr(ccAmount)}</span>
                      </div>
                      {selectedCc ? (
                        <div className="mt-1 flex items-center justify-between text-[10px] text-muted-foreground">
                          <span>Disponible p/ esta venta</span>
                          <span
                            className={cn(
                              "tabular-nums font-semibold",
                              ccAmount > selectedCc.available_to_spend + 0.009
                                ? "text-destructive"
                                : "text-emerald-600 dark:text-emerald-400"
                            )}
                          >
                            {formatMoneyAr(selectedCc.available_to_spend)}
                          </span>
                        </div>
                      ) : null}
                    </>
                  ) : null}
                  {fiscalCustomerPayload ? (
                    <>
                      <div className="mt-1 flex items-center justify-between text-left">
                        <span>Condicion fiscal</span>
                        <span className="max-w-[55%] truncate text-right font-medium">
                          {fiscalCustomerPayload.taxCondition === "consumidor_final"
                            ? "Consumidor final"
                            : fiscalCustomerPayload.taxCondition === "monotributista"
                              ? "Monotributista"
                              : fiscalCustomerPayload.taxCondition === "ri"
                                ? "Responsable inscripto"
                                : "Exento"}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between text-left">
                        <span>Cliente fiscal</span>
                        <span className="max-w-[55%] truncate text-right font-medium">
                          {fiscalCustomerPayload.name}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between text-left">
                        <span>{fiscalCustomerPayload.documentType.toUpperCase()}</span>
                        <span className="font-medium">{fiscalCustomerPayload.documentNumber}</span>
                      </div>
                    </>
                  ) : null}
                  {pendingPayload.cash_received != null ? (
                    <div className="mt-1 flex items-center justify-between">
                      <span>Recibido</span>
                      <span>${pendingPayload.cash_received.toFixed(2)}</span>
                    </div>
                  ) : null}
                  {business?.ticket_footer ? <div className="mt-3 font-bold">{business.ticket_footer}</div> : null}
                </div>

                {mpAmountPreview > 0 ? (
                  <div className="mt-4 rounded-xl border border-sky-500/25 bg-sky-500/[0.07] p-4 dark:bg-sky-500/10">
                    <div className="text-center text-xs font-semibold uppercase tracking-wide text-sky-900 dark:text-sky-100">
                      {resolveLabel("mercadopago")}
                      {pendingPayload.payment_method === "mixed" ? (
                        <span className="mt-1 block font-normal normal-case text-muted-foreground">
                          Monto con este medio: ${mpAmountPreview.toFixed(2)}
                        </span>
                      ) : null}
                    </div>
                    {!mercadoPagoQrReady ? (
                      <p className="mt-2 text-center text-xs leading-relaxed text-muted-foreground">
                        Para mostrar el QR, configurá el access token y el ID de caja en{" "}
                        <Link
                          href="/app/settings"
                          className="font-medium text-sky-700 underline underline-offset-2 dark:text-sky-300"
                        >
                          Configuración → Mercado Pago (QR)
                        </Link>
                        .
                      </p>
                    ) : mpQrLoading ? (
                      <div className="mt-4 flex justify-center py-8 text-sm text-muted-foreground">
                          Enviando el importe al QR fijo…
                      </div>
                    ) : mpQrError ? (
                      <div className="mt-4 space-y-3 text-center">
                        <p className="text-sm text-destructive">{mpQrError}</p>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="rounded-lg"
                          onClick={() => setMpQrRetryTick((t) => t + 1)}
                        >
                          Reintentar QR
                        </Button>
                      </div>
                    ) : mpQrData ? (
                      <div className="mt-4 flex flex-col items-center gap-3">
                        <div
                          className="flex size-16 items-center justify-center rounded-2xl border border-sky-400/35 bg-sky-500/10 text-sky-600 shadow-[0_12px_30px_-18px_rgba(14,165,233,.8)] dark:text-sky-300"
                          aria-hidden="true"
                        >
                          <CircleDollarSign className="size-9" strokeWidth={1.8} />
                        </div>
                        <div className="text-center">
                          <p className="text-base font-semibold">Esperando acreditación</p>
                          <p className="mt-1 max-w-xs text-xs leading-snug text-muted-foreground">
                            El cliente debe pagar desde el QR fijo de la caja. El importe de ${mpAmountPreview.toFixed(2)} ya fue enviado a Mercado Pago.
                          </p>
                        </div>
                        {onMercadoPagoAutoPaid ? (
                          <p className="max-w-xs text-center text-[11px] font-medium leading-snug text-sky-900/90 dark:text-sky-100/90">
                            Podés dejar esta pantalla abierta. Cuando Mercado Pago confirme la acreditación, la venta se
                            registrará automáticamente.
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ) : null}

                <div className="mt-4 flex items-center justify-between rounded-xl border bg-background px-4 py-3">
                  <div className="text-sm">Imprimir al confirmar</div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={printTicket}
                    onClick={togglePrintTicket}
                    className={
                      "relative h-7 w-12 rounded-full border transition " +
                      (printTicket
                        ? "border-[var(--pos-accent)] bg-[var(--pos-accent)]"
                        : "border-[var(--pos-border)] bg-[var(--pos-surface-2)]")
                    }
                  >
                    <span
                      className={
                        "absolute top-0.5 size-6 rounded-full bg-white transition " +
                        (printTicket ? "left-[calc(100%-1.625rem)]" : "left-0.5")
                      }
                    />
                  </button>
                </div>

              </div>

                <div className="grid shrink-0 grid-cols-[minmax(0,.75fr)_minmax(0,1.25fr)] gap-2 border-t bg-card/95 p-3 pb-[max(.75rem,env(safe-area-inset-bottom))] shadow-[0_-14px_35px_-24px_rgba(15,23,42,.8)] backdrop-blur sm:p-4">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setTransferConfirmOpen(false);
                      void abandonMercadoPagoPending();
                      setPreviewOpen(false);
                    }}
                    disabled={pending}
                    className="h-12 rounded-xl"
                  >
                    Volver
                  </Button>
                  <Button
                    type="button"
                    onClick={() => {
                      if (payloadInvolvesTransfer(pendingPayload)) {
                        setTransferConfirmOpen(true);
                        return;
                      }
                      void (async () => {
                        if (mpExternalRef) {
                          await cancelMercadoPagoPosCheckout(mpExternalRef);
                          setMpExternalRef(null);
                        }
                        onConfirm({
                          ...pendingPayload,
                          print_ticket: printTicket,
                          customer_id: payloadUsesCuentaCorriente(pendingPayload) ? customerId || null : null,
                          fiscal_customer: fiscalCustomerPayload,
                        });
                      })();
                    }}
                    disabled={
                      pending ||
                      mpQrFlowActive ||
                      (payloadUsesCuentaCorriente(pendingPayload) && ccFirstScreenDisabled) ||
                      !fiscalCustomerReady
                    }
                    variant={mpQrFlowActive ? "outline" : "default"}
                    className={cn(
                      "h-12 rounded-xl px-3 text-sm font-extrabold shadow-lg",
                      !mpQrFlowActive && "bg-gradient-to-r from-emerald-600 to-blue-600 text-white hover:from-emerald-500 hover:to-blue-500"
                    )}
                  >
                    {pending
                      ? "Procesando..."
                      : mpQrFlowActive
                        ? "ESPERANDO ACREDITACIÓN"
                        : "CONFIRMAR VENTA"}
                  </Button>
                </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {open && transferConfirmOpen && pendingPayload ? (
          <motion.div
            data-payment-flow-modal
            className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 p-2 pb-[max(.5rem,env(safe-area-inset-bottom))] backdrop-blur-[1px] sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="transfer-confirm-title"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setTransferConfirmOpen(false);
            }}
          >
            <motion.div
              className="w-full max-w-sm rounded-2xl border border-border/80 bg-card p-5 shadow-2xl"
              initial={{ y: 10, opacity: 0, scale: 0.98 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 10, opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.15 }}
            >
              <div className="flex items-start gap-3">
                <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-violet-600 dark:text-violet-400">
                  <Landmark className="size-5" />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div id="transfer-confirm-title" className="font-semibold tracking-tight">
                    {resolveLabel("transfer")}
                  </div>
                  <p className="text-sm leading-snug text-muted-foreground">
                    Verificá en tu banco o app que el importe de{" "}
                    <span className="font-semibold text-foreground">${finalTotal.toFixed(2)}</span> ya ingresó. Recién
                    entonces registramos la venta.
                  </p>
                </div>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-2">
                <Button type="button" variant="outline" onClick={() => setTransferConfirmOpen(false)} disabled={pending}>
                  Revisar de nuevo
                </Button>
                <Button
                  ref={transferConfirmButtonRef}
                  type="button"
                  className="bg-violet-600 text-white hover:bg-violet-700"
                  disabled={pending}
                  onClick={() => {
                    void (async () => {
                      if (mpExternalRef) {
                        await cancelMercadoPagoPosCheckout(mpExternalRef);
                        setMpExternalRef(null);
                      }
                      onConfirm({
                        ...pendingPayload,
                        print_ticket: printTicket,
                        customer_id: payloadUsesCuentaCorriente(pendingPayload) ? customerId || null : null,
                        fiscal_customer: fiscalCustomerPayload,
                      });
                      setTransferConfirmOpen(false);
                    })();
                  }}
                >
                  {pending ? "Registrando…" : "Sí, ya ingresó"}
                </Button>
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
