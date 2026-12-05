"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  BarChart3,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  FileText,
  FolderClock,
  Plus,
  Printer,
  RotateCcw,
  Receipt,
  Wallet,
  XCircle,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { FiscalVoucher } from "@/features/billing/types";
import { canReissueFiscalVoucher, fiscalVatRateLabels, readFiscalTaxDetails, readFiscalVoucherTaxBreakdown, voucherTypeLabel } from "@/features/billing/types";
import { emitCreditNoteForVoucher, emitDebitNoteForVoucher, closeConsolidatedPeriod } from "@/app/app/(main)/settings/fiscal-actions";
import { getFiscalVouchersForReport, reissueFiscalVoucher, type PendingConsolidationRow } from "@/app/app/(main)/facturacion/actions";
import { generateTicketHtml, type PosBusinessInfo } from "@/lib/ticket-utils";
import { printFiscalVoucherReceipt, printFiscalVoucherTicket } from "@/lib/fiscal-ticket-utils";
import { exportStyledWorkbook } from "@/lib/excel-utils";

type Props = {
  vouchers: FiscalVoucher[];
  fiscalActive: boolean;
  billingMode: "per_sale" | "consolidated" | null;
  pendingConsolidation: PendingConsolidationRow[];
  pendingByPeriod: Record<string, number>;
  business: PosBusinessInfo;
};

type RangeFilter = "today" | "week" | "all";
type GroupMode = "flat" | "day" | "week";

type GroupBlock = {
  key: string;
  label: string;
  vouchers: FiscalVoucher[];
  total: number;
  approvedCount: number;
};

type DailySummary = {
  date: string;
  label: string;
  vouchers: FiscalVoucher[];
  total: number;
  approvedCount: number;
  rejectedCount: number;
};

const STATUS_LABELS: Record<string, string> = {
  approved: "Aprobado",
  rejected: "Rechazado",
  pending: "Pendiente",
  voided_nc: "Anulado (NC)",
};

function money(value: number) {
  return `$${Number(value || 0).toLocaleString("es-AR")}`;
}

function parseDateAsLocal(date: string) {
  return new Date(`${date}T00:00:00`);
}

function startOfWeek(date: Date) {
  const copy = new Date(date);
  const day = copy.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + diff);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function formatDateLabel(date: string) {
  return parseDateAsLocal(date).toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatWeekLabel(date: string) {
  const start = startOfWeek(parseDateAsLocal(date));
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  return `${start.toLocaleDateString("es-AR", { day: "2-digit", month: "short" })} - ${end.toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "short",
  })}`;
}

function localMonthValue() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function monthDateRange(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  const lastDay = new Date(year!, monthNumber!, 0).getDate();
  return { from: `${month}-01`, to: `${month}-${String(lastDay).padStart(2, "0")}` };
}

function statusTone(status: FiscalVoucher["status"]) {
  if (status === "approved") return "bg-emerald-100 text-emerald-700 ring-emerald-200";
  if (status === "rejected") return "bg-rose-100 text-rose-700 ring-rose-200";
  if (status === "voided_nc") return "bg-slate-200 text-slate-700 ring-slate-300";
  return "bg-amber-100 text-amber-700 ring-amber-200";
}

function buildReportHtml(params: {
  business: PosBusinessInfo;
  rows: FiscalVoucher[];
  rangeFilter: RangeFilter;
  grouped: GroupBlock[];
  totals: {
    totalIssued: number;
    approvedAmount: number;
    approvedCount: number;
    rejectedCount: number;
  };
}) {
  const { business, rows, rangeFilter, grouped, totals } = params;
  const titleBusiness = business?.name ?? "Mi negocio";
  const generatedAt = new Date().toLocaleString("es-AR");
  const rangeLabel = rangeFilter === "today" ? "Hoy" : rangeFilter === "week" ? "Ultimos 7 dias" : "Todo el historial";

  const groupMarkup = grouped
    .map((group) => {
      const rowsMarkup = group.vouchers
        .map(
          (voucher) => `
            <tr>
              <td>${voucher.issue_date}</td>
              <td>${voucherTypeLabel(voucher.voucher_type)}</td>
              <td>${String(voucher.pos_number).padStart(4, "0")}-${String(voucher.voucher_number).padStart(8, "0")}</td>
              <td>${voucher.buyer_name ?? "Consumidor Final"}</td>
              <td style="text-align:right;">${money(Number(voucher.total))}</td>
              <td>${STATUS_LABELS[voucher.status] ?? voucher.status}</td>
            </tr>
          `
        )
        .join("");

      return `
        <section class="group">
          <div class="group-head">
            <div>
              <div class="group-title">${group.label}</div>
              <div class="group-sub">${group.approvedCount} aprobados</div>
            </div>
            <div class="group-total">${money(group.total)}</div>
          </div>
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Tipo</th>
                <th>Numero</th>
                <th>Cliente</th>
                <th>Total</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>${rowsMarkup}</tbody>
          </table>
        </section>
      `;
    })
    .join("");

  return `<!DOCTYPE html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <title>Reporte de facturacion</title>
    <style>
      @page { size: A4; margin: 18mm 14mm; }
      body { font-family: Arial, sans-serif; color: #14213d; margin: 0; }
      .header { display: flex; justify-content: space-between; gap: 16px; align-items: flex-start; margin-bottom: 20px; }
      .brand { font-size: 28px; font-weight: 800; }
      .muted { color: #5f6c80; font-size: 12px; line-height: 1.5; }
      .summary { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 18px; }
      .card { border: 1px solid #d7e3f1; border-radius: 14px; padding: 12px; background: linear-gradient(180deg, #f9fcff 0%, #eef6fb 100%); }
      .card h4 { margin: 0 0 6px; font-size: 12px; text-transform: uppercase; color: #62809b; letter-spacing: 0.08em; }
      .card strong { font-size: 24px; }
      .group { margin-top: 16px; border: 1px solid #d7e3f1; border-radius: 16px; overflow: hidden; }
      .group-head { display: flex; justify-content: space-between; gap: 16px; align-items: center; padding: 12px 14px; background: linear-gradient(90deg, #e8f7f3 0%, #f8fbff 100%); border-bottom: 1px solid #d7e3f1; }
      .group-title { font-size: 16px; font-weight: 700; }
      .group-sub { font-size: 12px; color: #5f6c80; }
      .group-total { font-size: 22px; font-weight: 800; }
      table { width: 100%; border-collapse: collapse; }
      th, td { padding: 10px 12px; font-size: 12px; border-bottom: 1px solid #edf2f7; text-align: left; }
      th { text-transform: uppercase; color: #6f7f91; background: #fbfdff; font-size: 11px; letter-spacing: 0.04em; }
      tr:last-child td { border-bottom: none; }
      .footer { margin-top: 20px; font-size: 11px; color: #708090; }
    </style>
  </head>
  <body>
    <div class="header">
      <div>
        <div class="brand">${titleBusiness}</div>
        <div class="muted">
          Reporte de facturacion ARCA<br />
          Rango: ${rangeLabel}<br />
          Generado: ${generatedAt}
        </div>
      </div>
      <div class="muted" style="text-align:right;">
        ${business?.cuit ? `CUIT: ${business.cuit}<br />` : ""}
        ${business?.address ? `${business.address}<br />` : ""}
        ${business?.phone ? `Tel: ${business.phone}` : ""}
      </div>
    </div>

    <div class="summary">
      <div class="card"><h4>Total comprobantes</h4><strong>${rows.length}</strong></div>
      <div class="card"><h4>Total aprobado</h4><strong>${money(totals.approvedAmount)}</strong></div>
      <div class="card"><h4>Aprobados</h4><strong>${totals.approvedCount}</strong></div>
      <div class="card"><h4>Rechazados</h4><strong>${totals.rejectedCount}</strong></div>
    </div>

    ${groupMarkup}

    <div class="footer">
      Reporte generado desde la pantalla de facturacion del POS.
    </div>
    <script>window.onload = () => window.print();</script>
  </body>
</html>`;
}

export function FacturacionClient({
  vouchers,
  fiscalActive,
  billingMode,
  pendingConsolidation,
  pendingByPeriod,
  business,
}: Props) {
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();
  const [retry, setRetry] = React.useState<{
    voucher: FiscalVoucher;
    buyerName: string;
    buyerDocNumber: string;
    receiverVatCondition: string;
  } | null>(null);
  const [rangeFilter, setRangeFilter] = React.useState<RangeFilter>("today");
  const [groupMode, setGroupMode] = React.useState<GroupMode>("day");
  const [reportMonth, setReportMonth] = React.useState(localMonthValue);
  const [exportingMonthlyReport, setExportingMonthlyReport] = React.useState(false);
  const [debitModal, setDebitModal] = React.useState<{
    voucher: FiscalVoucher;
    amount: string;
    description: string;
  } | null>(null);
  const [ticketPreview, setTicketPreview] = React.useState<FiscalVoucher | null>(null);
  const ticketPreviewHtml = React.useMemo(() => {
    if (!ticketPreview) return "";
    return generateTicketHtml({
      kind: "sale",
      business,
      saleId: ticketPreview.sale_id ?? ticketPreview.id,
      created_at: ticketPreview.created_at,
      customerName: ticketPreview.buyer_name ?? "Consumidor Final",
      items: (ticketPreview.fiscal_voucher_items ?? []).map((item) => ({
        name: item.name,
        quantity: Number(item.quantity ?? 0),
        unit_price: Number(item.unit_price ?? 0),
      })),
      total: Number(ticketPreview.total ?? 0),
      fiscal: {
        voucherTypeLabel: voucherTypeLabel(ticketPreview.voucher_type),
        posNumber: ticketPreview.pos_number,
        voucherNumber: ticketPreview.voucher_number,
        cae: ticketPreview.cae ?? "",
        caeExpiresAt: ticketPreview.cae_expires_at ?? "",
        qrPayload: ticketPreview.qr_payload ?? "",
        fiscalTaxDetails: readFiscalTaxDetails(ticketPreview.voucher_type, ticketPreview.afip_result),
      },
    });
  }, [business, ticketPreview]);

  const today = new Date().toISOString().slice(0, 10);
  const startWeek = React.useMemo(() => {
    const value = new Date();
    value.setDate(value.getDate() - 6);
    value.setHours(0, 0, 0, 0);
    return value;
  }, []);

  const rows = React.useMemo(() => {
    if (rangeFilter === "today") return vouchers.filter((voucher) => voucher.issue_date === today);
    if (rangeFilter === "week") {
      return vouchers.filter((voucher) => parseDateAsLocal(voucher.issue_date) >= startWeek);
    }
    return vouchers;
  }, [rangeFilter, startWeek, today, vouchers]);

  const groupedRows = React.useMemo<GroupBlock[]>(() => {
    if (groupMode === "flat") {
      return [
        {
          key: "all",
          label: "Todos los comprobantes",
          vouchers: rows,
          total: rows.filter((voucher) => voucher.status === "approved").reduce((sum, voucher) => sum + Number(voucher.total), 0),
          approvedCount: rows.filter((voucher) => voucher.status === "approved").length,
        },
      ];
    }

    const map = new Map<string, FiscalVoucher[]>();
    for (const voucher of rows) {
      const key = groupMode === "week" ? formatWeekLabel(voucher.issue_date) : voucher.issue_date;
      map.set(key, [...(map.get(key) ?? []), voucher]);
    }

    return Array.from(map.entries()).map(([key, list]) => ({
      key,
      label: groupMode === "week" ? key : formatDateLabel(key),
      vouchers: list,
      total: list.filter((voucher) => voucher.status === "approved").reduce((sum, voucher) => sum + Number(voucher.total), 0),
      approvedCount: list.filter((voucher) => voucher.status === "approved").length,
    }));
  }, [groupMode, rows]);

  const stats = React.useMemo(() => {
    const approved = rows.filter((voucher) => voucher.status === "approved");
    const rejected = rows.filter((voucher) => voucher.status === "rejected");
    const pendingRows = rows.filter((voucher) => voucher.status === "pending");
    const approvedAmount = approved.reduce((sum, voucher) => sum + Number(voucher.total), 0);
    const avgApproved = approved.length ? approvedAmount / approved.length : 0;

    return {
      totalIssued: rows.length,
      approvedCount: approved.length,
      rejectedCount: rejected.length,
      pendingCount: pendingRows.length,
      approvedAmount,
      avgApproved,
    };
  }, [rows]);

  const dailySummaries = React.useMemo<DailySummary[]>(() => {
    const byDate = new Map<string, FiscalVoucher[]>();
    for (const voucher of rows) {
      byDate.set(voucher.issue_date, [...(byDate.get(voucher.issue_date) ?? []), voucher]);
    }

    return Array.from(byDate.entries())
      .sort(([a], [b]) => (a < b ? 1 : -1))
      .map(([date, list]) => ({
        date,
        label: formatDateLabel(date),
        vouchers: list,
        total: list
          .filter((voucher) => voucher.status === "approved")
          .reduce((sum, voucher) => sum + Number(voucher.total), 0),
        approvedCount: list.filter((voucher) => voucher.status === "approved").length,
        rejectedCount: list.filter((voucher) => voucher.status === "rejected").length,
      }));
  }, [rows]);

  const [expandedDates, setExpandedDates] = React.useState<string[]>([]);

  React.useEffect(() => {
    if (dailySummaries.length === 0) {
      setExpandedDates([]);
      return;
    }
    setExpandedDates((current) => {
      const valid = current.filter((date) => dailySummaries.some((item) => item.date === date));
      if (valid.length > 0) return valid;
      return [dailySummaries[0]!.date];
    });
  }, [dailySummaries]);

  const currentMonthChart = React.useMemo(() => {
    const currentMonth = new Date().toISOString().slice(0, 7);
    const monthlyRows = vouchers.filter((voucher) => voucher.issue_date.startsWith(currentMonth));
    const lastDay = new Date(Number(currentMonth.slice(0, 4)), Number(currentMonth.slice(5, 7)), 0).getDate();
    const totals = new Map<number, number>();

    for (const voucher of monthlyRows) {
      if (voucher.status !== "approved") continue;
      const day = Number(voucher.issue_date.slice(8, 10));
      totals.set(day, (totals.get(day) ?? 0) + Number(voucher.total));
    }

    const points = Array.from({ length: lastDay }, (_, index) => {
      const day = index + 1;
      return {
        day,
        label: String(day).padStart(2, "0"),
        total: totals.get(day) ?? 0,
      };
    });

    const max = Math.max(...points.map((point) => point.total), 0);
    return {
      monthLabel: new Date(`${currentMonth}-01T00:00:00`).toLocaleDateString("es-AR", {
        month: "long",
        year: "numeric",
      }),
      points,
      max,
    };
  }, [vouchers]);

  const emitNc = (id: string) => {
    startTransition(async () => {
      try {
        await emitCreditNoteForVoucher(id);
        toast.success("Nota de credito emitida");
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Error");
      }
    });
  };

  const openDebitNote = (voucher: FiscalVoucher) => {
    setDebitModal({
      voucher,
      amount: Number(voucher.total || 0).toLocaleString("es-AR", { useGrouping: false }),
      description: `Diferencia sobre ${voucherTypeLabel(voucher.voucher_type)} ${String(voucher.pos_number).padStart(4, "0")}-${String(voucher.voucher_number).padStart(8, "0")}`,
    });
  };

  const submitDebitNote = () => {
    if (!debitModal) return;
    const amount = Number(debitModal.amount.replace(",", "."));
    startTransition(async () => {
      try {
        await emitDebitNoteForVoucher({
          voucherId: debitModal.voucher.id,
          description: debitModal.description,
          amount,
        });
        toast.success("Nota de debito emitida");
        setDebitModal(null);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Error");
      }
    });
  };

  const openRetry = (voucher: FiscalVoucher) => {
    const condition = (voucher.afip_result as { receiverVatCondition?: number } | null)?.receiverVatCondition;
    setRetry({
      voucher,
      buyerName: voucher.buyer_name ?? "",
      buyerDocNumber: voucher.buyer_doc_number === "0" ? "" : voucher.buyer_doc_number,
      receiverVatCondition: condition == null ? "" : String(condition),
    });
  };

  const submitRetry = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!retry) return;
    startTransition(async () => {
      try {
        const result = await reissueFiscalVoucher(retry.voucher.id, {
          buyerDocNumber: retry.buyerDocNumber,
          buyerName: retry.buyerName,
          receiverVatCondition: Number(retry.receiverVatCondition),
        });
        toast.success(`Comprobante autorizado · ${result.posNumber}-${result.voucherNumber}`);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "No se pudo reemitir el comprobante.");
      } finally {
        setRetry(null);
        router.refresh();
      }
    });
  };

  const reprintFactura = (voucher: FiscalVoucher) => {
    if (!voucher.cae) return;
    printFiscalVoucherTicket(voucher, business);
  };

  const reprintTicket = (voucher: FiscalVoucher) => {
    if (!voucher.cae) return;
    printFiscalVoucherReceipt(voucher, business);
  };

  const viewTicket = (voucher: FiscalVoucher) => {
    if (!voucher.cae) return;
    setTicketPreview(voucher);
  };

  const exportReportPdf = () => {
    if (rows.length === 0) {
      toast.error("No hay comprobantes para exportar");
      return;
    }
    const html = buildReportHtml({
      business,
      rows,
      rangeFilter,
      grouped: groupedRows,
      totals: {
        totalIssued: stats.totalIssued,
        approvedAmount: stats.approvedAmount,
        approvedCount: stats.approvedCount,
        rejectedCount: stats.rejectedCount,
      },
    });
    const win = window.open("", "_blank", "width=1100,height=900");
    if (!win) {
      toast.error("No se pudo abrir la ventana de impresion");
      return;
    }
    win.document.write(html);
    win.document.close();
  };

  const exportMonthlyWorkbook = async () => {
    if (!/^\d{4}-\d{2}$/.test(reportMonth)) {
      toast.error("Selecciona un periodo valido");
      return;
    }
    setExportingMonthlyReport(true);
    try {
      const { from, to } = monthDateRange(reportMonth);
      const monthlyRows = await getFiscalVouchersForReport({ from, to });
      if (monthlyRows.length === 0) {
        toast.error("No hay comprobantes en ese periodo");
        return;
      }

      const dates = Array.from(new Set(monthlyRows.map((voucher) => voucher.issue_date))).sort();
      const countByStatus = (list: FiscalVoucher[], status: FiscalVoucher["status"]) =>
        list.filter((voucher) => voucher.status === status).length;
      const amountByStatus = (list: FiscalVoucher[], status: FiscalVoucher["status"]) =>
        list.filter((voucher) => voucher.status === status).reduce((sum, voucher) => sum + Number(voucher.total || 0), 0);

      const dailyRows = dates.map((date) => {
        const dayRows = monthlyRows.filter((voucher) => voucher.issue_date === date);
        return {
          Fecha: date,
          "Comprobantes emitidos": dayRows.length,
          "Aprobados": countByStatus(dayRows, "approved"),
          "Total aprobado": amountByStatus(dayRows, "approved"),
          "Rechazados": countByStatus(dayRows, "rejected"),
          "Total rechazado": amountByStatus(dayRows, "rejected"),
          "Pendientes": countByStatus(dayRows, "pending"),
          "Total pendiente": amountByStatus(dayRows, "pending"),
          "Anulados por NC": countByStatus(dayRows, "voided_nc"),
        };
      });

      const sum = (key: keyof (typeof dailyRows)[number]) => dailyRows.reduce((total, row) => total + Number(row[key] || 0), 0);
      dailyRows.push({
        Fecha: "TOTAL DEL PERIODO",
        "Comprobantes emitidos": sum("Comprobantes emitidos"),
        Aprobados: sum("Aprobados"),
        "Total aprobado": sum("Total aprobado"),
        Rechazados: sum("Rechazados"),
        "Total rechazado": sum("Total rechazado"),
        Pendientes: sum("Pendientes"),
        "Total pendiente": sum("Total pendiente"),
        "Anulados por NC": sum("Anulados por NC"),
      });

      const reportRows = monthlyRows.map((voucher) => ({
        voucher,
        tax: readFiscalVoucherTaxBreakdown(voucher.afip_result),
        reference: {
          Fecha: voucher.issue_date,
          Ambiente: voucher.environment === "homolog" ? "Homologación" : "Producción",
          Tipo: voucherTypeLabel(voucher.voucher_type),
          Número: voucher.voucher_number > 0
            ? `${String(voucher.pos_number).padStart(4, "0")}-${String(voucher.voucher_number).padStart(8, "0")}`
            : "",
          "ID de venta": voucher.sale_id ?? "",
        },
      }));
      const operationRows = reportRows.map(({ voucher, tax, reference }) => {
        const details = voucher as FiscalVoucher & { buyer_doc_type?: number | null; concept?: number | null };
        return {
          ...reference,
          "Punto de venta": voucher.pos_number || "",
          Cliente: voucher.buyer_name ?? "Consumidor Final",
          "Tipo documento": details.buyer_doc_type ?? "",
          Documento: voucher.buyer_doc_number || "",
          Estado: STATUS_LABELS[voucher.status] ?? voucher.status,
          "Motivo de rechazo": voucher.rejection_reason ?? "",
          "Importe neto gravado": tax?.ImpNeto ?? "",
          "Importe exento": tax?.ImpOpEx ?? "",
          "Importe no gravado": tax?.ImpTotConc ?? "",
          "Importe de IVA": tax?.ImpIVA ?? "",
          "Importe de otros tributos": tax?.ImpTrib ?? "",
          Total: Number(voucher.total || 0),
          CAE: voucher.cae ?? "",
          "Vencimiento CAE": voucher.cae_expires_at ?? "",
          Concepto: details.concept ?? "",
        };
      });

      const rejectedRows = reportRows
        .filter(({ voucher }) => voucher.status === "rejected")
        .map(({ voucher, reference }) => ({
          ...reference,
          Cliente: voucher.buyer_name ?? "",
          Total: Number(voucher.total ?? 0),
          "Motivo de rechazo": voucher.rejection_reason?.trim() || "Sin motivo registrado",
        }));
      const vatRows = reportRows.flatMap(({ reference, tax }) =>
        (tax?.Iva ?? []).map((rate) => ({
          ...reference,
          Alícuota: fiscalVatRateLabels[rate.Id] ?? `Código ${rate.Id}`,
          "Importe neto gravado": rate.BaseImp,
          "Importe de IVA": rate.Importe,
        }))
      );

      const itemRows = reportRows.flatMap(({ voucher, reference }) =>
        (voucher.fiscal_voucher_items ?? []).map((item) => ({
          ...reference,
          Cliente: voucher.buyer_name ?? "Consumidor Final",
          Articulo: item.name,
          Cantidad: Number(item.quantity || 0),
          "Precio unitario": Number(item.unit_price || 0),
          Subtotal: Number(item.subtotal || 0),
        }))
      );

      exportStyledWorkbook(
        [
          { name: "Resumen diario", data: dailyRows },
          { name: "Operaciones", data: operationRows, wrapColumns: ["Motivo de rechazo"] },
          { name: "IVA por alícuota", data: vatRows },
          { name: "Rechazos", data: rejectedRows, wrapColumns: ["Motivo de rechazo"] },
          { name: "Detalle articulos", data: itemRows },
        ],
        `reporte-facturacion-${reportMonth}`
      );
      toast.success(`Reporte descargado: ${monthlyRows.length} comprobantes`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo descargar el reporte");
    } finally {
      setExportingMonthlyReport(false);
    }
  };

  const closePeriod = (period: string) => {
    startTransition(async () => {
      try {
        await closeConsolidatedPeriod(period);
        toast.success("Periodo facturado");
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Fase 2 pendiente");
      }
    });
  };

  const toggleDate = (date: string) => {
    setExpandedDates((current) =>
      current.includes(date) ? current.filter((item) => item !== date) : [...current, date]
    );
  };

  if (!fiscalActive) {
    return (
      <div className="rounded-3xl border border-dashed border-amber-300 bg-[linear-gradient(180deg,rgba(255,248,229,0.9),rgba(255,251,240,0.75))] p-8 text-center">
        <p className="font-semibold">Facturacion electronica no activa</p>
        <p className="mt-2 text-sm text-muted-foreground">
          Configura certificados y activa la facturacion en Configuracion {"->"} Facturacion ARCA.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {retry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4">
          <form onSubmit={submitRetry} role="dialog" aria-modal="true" aria-labelledby="retry-title"
            className="flex max-h-[calc(100dvh-2rem)] w-full min-w-0 max-w-lg flex-col overflow-hidden rounded-2xl bg-card shadow-xl">
            <div className="grid min-h-0 min-w-0 grid-cols-[minmax(0,1fr)] gap-4 overflow-y-auto p-5">
              <div>
                <h3 id="retry-title" className="text-lg font-semibold">Reemitir {voucherTypeLabel(retry.voucher.voucher_type)}</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  Se solicitará el CAE sobre la venta existente en {retry.voucher.environment === "homolog" ? "homologación" : "producción"}.
                </p>
              </div>
              <p className="min-w-0 whitespace-pre-wrap rounded-md bg-muted p-3 text-xs [overflow-wrap:anywhere]">{retry.voucher.rejection_reason}</p>
              {retry.voucher.voucher_type !== 11 && (
                <label className="grid min-w-0 grid-cols-1 gap-2 text-sm font-medium">
                  Condición de IVA del cliente
                  <select required value={retry.receiverVatCondition} disabled={pending}
                    onChange={(event) => setRetry({ ...retry, receiverVatCondition: event.target.value })}
                    className="h-10 w-full min-w-0 rounded-md border border-input bg-background px-3">
                    <option value="">Seleccioná la condición</option>
                    {retry.voucher.voucher_type === 1 ? (
                      <>
                        <option value="1">Responsable inscripto</option>
                        <option value="6">Monotributista</option>
                      </>
                    ) : (
                      <>
                        <option value="5">Consumidor final</option>
                        <option value="4">Exento</option>
                      </>
                    )}
                  </select>
                </label>
              )}
              <label className="grid min-w-0 grid-cols-1 gap-2 text-sm font-medium">
                Nombre o razón social
                <Input value={retry.buyerName} disabled={pending} onChange={(event) => setRetry({ ...retry, buyerName: event.target.value })} />
              </label>
              <label className="grid min-w-0 grid-cols-1 gap-2 text-sm font-medium">
                DNI o CUIT
                <Input value={retry.buyerDocNumber} disabled={pending} inputMode="numeric"
                  onChange={(event) => setRetry({ ...retry, buyerDocNumber: event.target.value })} />
              </label>
            </div>
            <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t bg-card px-5 py-4">
              <Button type="button" variant="outline" disabled={pending} onClick={() => setRetry(null)}>Cancelar</Button>
              <Button type="submit" disabled={pending}>{pending ? "Solicitando CAE…" : "Reemitir comprobante"}</Button>
            </div>
          </form>
        </div>
      )}
      {debitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4">
          <div className="w-full max-w-lg rounded-[28px] border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700">Nota de debito</p>
                <h3 className="mt-1 text-xl font-black text-slate-900">
                  {voucherTypeLabel(debitModal.voucher.voucher_type)}{" "}
                  {String(debitModal.voucher.pos_number).padStart(4, "0")}-{String(debitModal.voucher.voucher_number).padStart(8, "0")}
                </h3>
                <p className="mt-2 text-sm text-slate-600">
                  Carga el concepto y el monto adicional que quieres sumar sobre ese comprobante.
                </p>
              </div>
              <Button type="button" variant="outline" size="sm" className="rounded-full" onClick={() => setDebitModal(null)}>
                Cerrar
              </Button>
            </div>

            <div className="mt-5 grid gap-4">
              <label className="grid gap-2 text-sm font-medium text-slate-700">
                Descripcion
                <Input
                  value={debitModal.description}
                  onChange={(e) => setDebitModal((current) => (current ? { ...current, description: e.target.value } : current))}
                  placeholder="Ajuste, recargo, diferencia..."
                />
              </label>
              <label className="grid gap-2 text-sm font-medium text-slate-700">
                Monto adicional
                <Input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={debitModal.amount}
                  onChange={(e) => setDebitModal((current) => (current ? { ...current, amount: e.target.value } : current))}
                  placeholder="5000"
                />
              </label>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <Button type="button" variant="outline" className="rounded-full" onClick={() => setDebitModal(null)}>
                Cancelar
              </Button>
              <Button type="button" className="rounded-full" disabled={pending} onClick={submitDebitNote}>
                Emitir ND
              </Button>
            </div>
          </div>
        </div>
      )}

      {billingMode === "consolidated" && (
        <section className="rounded-3xl border border-amber-200/80 bg-[linear-gradient(135deg,rgba(255,247,216,0.9),rgba(255,252,244,0.95))] p-5 shadow-sm">
          <h2 className="text-sm font-bold uppercase tracking-[0.18em] text-amber-700">Facturacion consolidada</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Las ventas se acumulan sin CAE hasta cerrar el periodo. Desde aqui puedes ver lo pendiente antes de emitir.
          </p>
          <p className="mt-3 text-sm">
            <strong>{pendingConsolidation.length}</strong> ventas pendientes de facturar
          </p>
          {Object.keys(pendingByPeriod).length > 0 && (
            <ul className="mt-4 space-y-2 text-xs">
              {Object.entries(pendingByPeriod).map(([period, count]) => (
                <li
                  key={period}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200/80 bg-white/75 px-3 py-3"
                >
                  <span>
                    Periodo <strong>{period}</strong> · {count} venta{count === 1 ? "" : "s"}
                  </span>
                  <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => closePeriod(period)}>
                    Cerrar periodo y facturar
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section className="rounded-[28px] border border-slate-200/80 bg-[radial-gradient(circle_at_top_left,rgba(220,252,231,0.55),transparent_28%),linear-gradient(180deg,#ffffff_0%,#f7fbff_100%)] p-5 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-emerald-600">Panel fiscal</p>
            <h2 className="mt-1 text-2xl font-black tracking-tight text-slate-900">Resumen de comprobantes emitidos</h2>
            <p className="mt-2 max-w-2xl text-sm text-slate-600">
              Sigue lo facturado, detecta rechazos rapido y exporta un reporte listo para imprimir o guardar en PDF.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 rounded-full border bg-white px-3 py-2 text-xs font-semibold text-slate-700">
              <CalendarDays className="size-4" />
              <span>Periodo</span>
              <Input
                type="month"
                aria-label="Mes del reporte de facturacion"
                value={reportMonth}
                onChange={(event) => setReportMonth(event.target.value)}
                className="h-7 w-36 border-0 bg-transparent p-0 text-xs shadow-none focus-visible:ring-0"
              />
            </label>
            <Button type="button" variant="outline" className="rounded-full" disabled={exportingMonthlyReport} onClick={() => void exportMonthlyWorkbook()}>
              <Download className="size-4" />
              {exportingMonthlyReport ? "Preparando Excel..." : "Excel mensual"}
            </Button>
            <Button type="button" variant="outline" className="rounded-full" onClick={exportReportPdf}>
              <Download className="size-4" />
              Exportar PDF
            </Button>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          {[
            { key: "today", label: "Hoy" },
            { key: "week", label: "7 dias" },
            { key: "all", label: "Todo" },
          ].map((option) => (
            <button
              key={option.key}
              type="button"
              onClick={() => setRangeFilter(option.key as RangeFilter)}
              className={cn(
                "rounded-full border px-4 py-2 text-xs font-semibold transition",
                rangeFilter === option.key
                  ? "border-slate-900 bg-slate-900 text-white shadow-sm"
                  : "border-slate-200 bg-white/80 text-slate-700 hover:border-slate-300"
              )}
            >
              {option.label}
            </button>
          ))}

          <div className="mx-1 hidden h-9 w-px bg-slate-200 sm:block" />

          {[
            { key: "flat", label: "Lista" },
            { key: "day", label: "Por dia" },
            { key: "week", label: "Por semana" },
          ].map((option) => (
            <button
              key={option.key}
              type="button"
              onClick={() => setGroupMode(option.key as GroupMode)}
              className={cn(
                "rounded-full border px-4 py-2 text-xs font-semibold transition",
                groupMode === option.key
                  ? "border-emerald-500 bg-emerald-500 text-white shadow-sm"
                  : "border-emerald-100 bg-emerald-50/70 text-emerald-700 hover:border-emerald-200"
              )}
            >
              {option.label}
            </button>
          ))}
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-5">
          <MetricCard
            title="Facturado aprobado"
            value={money(stats.approvedAmount)}
            hint={`${stats.approvedCount} comprobantes`}
            icon={Wallet}
            tone="teal"
          />
          <MetricCard
            title="Promedio por comprobante"
            value={money(stats.avgApproved)}
            hint="Solo aprobados"
            icon={BarChart3}
            tone="blue"
          />
          <MetricCard
            title="Aprobados"
            value={String(stats.approvedCount)}
            hint="Con CAE"
            icon={CheckCircle2}
            tone="green"
          />
          <MetricCard
            title="Rechazados"
            value={String(stats.rejectedCount)}
            hint="Revisar motivo"
            icon={XCircle}
            tone="rose"
          />
          <MetricCard
            title="Pendientes"
            value={String(stats.pendingCount)}
            hint={`${stats.totalIssued} en rango`}
            icon={FolderClock}
            tone="amber"
          />
        </div>

        <div className="mt-6 rounded-[26px] border border-slate-200/80 bg-[linear-gradient(180deg,rgba(248,250,252,0.98),rgba(240,249,255,0.9))] p-4 shadow-sm">
          <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-700">Tendencia mensual</p>
              <h3 className="mt-1 text-lg font-bold text-slate-900">Facturado aprobado por dia</h3>
              <p className="mt-1 text-sm text-slate-600">
                Vista diaria de {currentMonthChart.monthLabel}. Te ayuda a detectar los dias mas fuertes de facturacion.
              </p>
            </div>
            <div className="rounded-full bg-white/80 px-3 py-1 text-xs font-semibold text-slate-600 ring-1 ring-slate-200">
              Maximo diario: {money(currentMonthChart.max)}
            </div>
          </div>

          <div className="mt-5">
            <MonthlyBillingChart points={currentMonthChart.points} max={currentMonthChart.max} />
          </div>
        </div>
      </section>

      <section className="space-y-4">
        {rows.length === 0 ? (
          <div className="rounded-[28px] border border-slate-200/80 bg-[linear-gradient(180deg,#ffffff_0%,#f8fbff_100%)] p-12 text-center shadow-sm">
            <CalendarDays className="mx-auto size-10 text-slate-300" />
            <p className="mt-4 text-lg font-semibold text-slate-900">No hay comprobantes en este rango</p>
            <p className="mt-2 text-sm text-slate-500">Prueba con otro periodo o espera nuevas emisiones desde el POS.</p>
          </div>
        ) : groupMode === "day" ? (
          <div className="space-y-3">
            {dailySummaries.map((summary) => {
              const expanded = expandedDates.includes(summary.date);
              return (
                <div
                  key={summary.date}
                  className="overflow-hidden rounded-[28px] border border-slate-200/80 bg-[linear-gradient(180deg,#ffffff_0%,#f5f9fc_100%)] shadow-sm"
                >
                  <button
                    type="button"
                    onClick={() => toggleDate(summary.date)}
                    className="flex w-full flex-col gap-3 border-b border-slate-200/80 bg-[linear-gradient(90deg,rgba(219,252,241,0.7),rgba(248,250,252,0.95))] px-5 py-4 text-left md:flex-row md:items-center md:justify-between"
                  >
                    <div className="flex items-start gap-3">
                      <div className="mt-0.5 rounded-full bg-white/90 p-1.5 ring-1 ring-slate-200">
                        {expanded ? <ChevronDown className="size-4 text-slate-700" /> : <ChevronRight className="size-4 text-slate-700" />}
                      </div>
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700">Resumen del dia</p>
                        <h3 className="mt-1 text-lg font-bold text-slate-900">{summary.label}</h3>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-3 text-sm">
                      <div className="rounded-full bg-white/80 px-3 py-1 text-slate-600 ring-1 ring-slate-200">
                        {summary.vouchers.length} comprobantes
                      </div>
                      <div className="rounded-full bg-emerald-50 px-3 py-1 font-semibold text-emerald-700 ring-1 ring-emerald-200">
                        {money(summary.total)}
                      </div>
                      {summary.rejectedCount > 0 && (
                        <div className="rounded-full bg-rose-50 px-3 py-1 font-semibold text-rose-700 ring-1 ring-rose-200">
                          {summary.rejectedCount} rechazado{summary.rejectedCount === 1 ? "" : "s"}
                        </div>
                      )}
                    </div>
                  </button>

                  {expanded && (
                    <div>
                      <div className="p-3 md:hidden">
                        <VoucherMobileCards
                          vouchers={summary.vouchers}
                          pending={pending}
                          onReprintTicket={viewTicket}
                          onReissue={openRetry}
                          onReprintInvoice={reprintFactura}
                          onEmitNc={emitNc}
                          onEmitNd={openDebitNote}
                        />
                      </div>
                      <div className="hidden overflow-x-auto md:block">
                      <table className="w-full min-w-[980px] text-left text-sm">
                        <thead className="bg-slate-50/90 text-[11px] uppercase tracking-[0.12em] text-slate-500">
                          <tr>
                            <th className="px-4 py-3">Tipo</th>
                            <th className="px-4 py-3">Numero</th>
                            <th className="px-4 py-3">Cliente</th>
                            <th className="px-4 py-3">Total</th>
                            <th className="px-4 py-3">CAE</th>
                            <th className="px-4 py-3">Vto CAE</th>
                            <th className="px-4 py-3">Estado</th>
                            <th className="px-4 py-3">Ambiente</th>
                            <th className="px-4 py-3 text-right">Acciones</th>
                          </tr>
                        </thead>
                        <tbody>
                          <VoucherRowsTable
                            vouchers={summary.vouchers}
                            pending={pending}
                            onReprintTicket={viewTicket}
                            onReissue={openRetry}
                            onReprintInvoice={reprintFactura}
                            onEmitNc={emitNc}
                            onEmitNd={openDebitNote}
                          />
                        </tbody>
                      </table>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          groupedRows.map((group) => (
            <div
              key={group.key}
              className="overflow-hidden rounded-[28px] border border-slate-200/80 bg-[linear-gradient(180deg,#ffffff_0%,#f5f9fc_100%)] shadow-sm"
            >
              <div className="flex flex-col gap-3 border-b border-slate-200/80 bg-[linear-gradient(90deg,rgba(219,252,241,0.7),rgba(248,250,252,0.95))] px-5 py-4 md:flex-row md:items-center md:justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700">
                    {groupMode === "week" ? "Semana fiscal" : "Vista general"}
                  </p>
                  <h3 className="mt-1 text-lg font-bold text-slate-900">{group.label}</h3>
                </div>
                <div className="flex flex-wrap gap-3 text-sm">
                  <div className="rounded-full bg-white/80 px-3 py-1 text-slate-600 ring-1 ring-slate-200">
                    {group.vouchers.length} comprobantes
                  </div>
                  <div className="rounded-full bg-emerald-50 px-3 py-1 font-semibold text-emerald-700 ring-1 ring-emerald-200">
                    {money(group.total)}
                  </div>
                </div>
              </div>

              <div className="p-3 md:hidden">
                <VoucherMobileCards
                  vouchers={group.vouchers}
                  pending={pending}
                  onReprintTicket={viewTicket}
                  onReissue={openRetry}
                  onReprintInvoice={reprintFactura}
                  onEmitNc={emitNc}
                  onEmitNd={openDebitNote}
                />
              </div>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[980px] text-left text-sm">
                  <thead className="bg-slate-50/90 text-[11px] uppercase tracking-[0.12em] text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Fecha</th>
                      <th className="px-4 py-3">Tipo</th>
                      <th className="px-4 py-3">Numero</th>
                      <th className="px-4 py-3">Cliente</th>
                      <th className="px-4 py-3">Total</th>
                      <th className="px-4 py-3">CAE</th>
                      <th className="px-4 py-3">Vto CAE</th>
                      <th className="px-4 py-3">Estado</th>
                      <th className="px-4 py-3">Ambiente</th>
                      <th className="px-4 py-3 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    <VoucherRowsTable
                      vouchers={group.vouchers}
                      pending={pending}
                      onReprintTicket={viewTicket}
                      onReissue={openRetry}
                      onReprintInvoice={reprintFactura}
                      onEmitNc={emitNc}
                      onEmitNd={openDebitNote}
                    />
                  </tbody>
                </table>
              </div>
            </div>
          ))
        )}
      </section>
      {ticketPreview ? (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-sm sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ticket-preview-title"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setTicketPreview(null);
          }}
        >
          <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b px-4 py-3 sm:px-5">
              <div>
                <h2 id="ticket-preview-title" className="font-bold text-slate-900">Ticket de venta</h2>
                <p className="text-xs text-slate-500">
                  Comprobante fiscal {String(ticketPreview.pos_number).padStart(4, "0")}-{String(ticketPreview.voucher_number).padStart(8, "0")}
                </p>
              </div>
              <Button type="button" variant="ghost" size="icon" aria-label="Cerrar vista previa" onClick={() => setTicketPreview(null)}>
                <XCircle className="size-5" />
              </Button>
            </div>
            <div className="min-h-0 flex-1 overflow-auto bg-slate-100 p-3 sm:p-5">
              <iframe
                title="Vista previa del ticket fiscal"
                srcDoc={ticketPreviewHtml}
                className="mx-auto h-[560px] w-full max-w-[380px] rounded-lg border-0 bg-white shadow"
                sandbox=""
              />
            </div>
            <div className="flex justify-end gap-2 border-t p-3 sm:px-5">
              <Button type="button" variant="outline" onClick={() => setTicketPreview(null)}>Cerrar</Button>
              <Button type="button" className={cn(voucherActionStyle, voucherTicketStyle)} onClick={() => reprintTicket(ticketPreview)}>
                <Printer className="size-4" /> Imprimir ticket
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function MetricCard({
  title,
  value,
  hint,
  icon: Icon,
  tone,
}: {
  title: string;
  value: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: "teal" | "blue" | "green" | "rose" | "amber";
}) {
  const toneClasses: Record<typeof tone, string> = {
    teal: "from-teal-50 to-cyan-50 border-teal-200/70 text-teal-700",
    blue: "from-sky-50 to-indigo-50 border-sky-200/70 text-sky-700",
    green: "from-emerald-50 to-lime-50 border-emerald-200/70 text-emerald-700",
    rose: "from-rose-50 to-orange-50 border-rose-200/70 text-rose-700",
    amber: "from-amber-50 to-yellow-50 border-amber-200/70 text-amber-700",
  };

  return (
    <div className={cn("rounded-[24px] border bg-gradient-to-br p-4 shadow-sm", toneClasses[tone])}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] opacity-80">{title}</p>
          <div className="mt-3 text-2xl font-black tracking-tight text-slate-900">{value}</div>
          <p className="mt-2 text-xs text-slate-600">{hint}</p>
        </div>
        <div className="rounded-2xl bg-white/80 p-2.5 shadow-sm ring-1 ring-black/5">
          <Icon className="size-4" />
        </div>
      </div>
    </div>
  );
}

function MonthlyBillingChart({
  points,
  max,
}: {
  points: Array<{ day: number; label: string; total: number }>;
  max: number;
}) {
  if (points.length === 0) {
    return <div className="rounded-2xl bg-white/70 p-6 text-sm text-slate-500">Todavia no hay datos del mes actual.</div>;
  }

  return (
    <div className="overflow-x-auto">
      <div className="flex min-w-[720px] items-end gap-2 rounded-[22px] bg-white/75 px-3 py-4 ring-1 ring-slate-200/70">
        {points.map((point) => {
          const height = max > 0 ? Math.max(10, (point.total / max) * 180) : 10;
          const active = point.total > 0;
          return (
            <div key={point.day} className="flex min-w-[18px] flex-1 flex-col items-center gap-2">
              <div className="text-[10px] font-semibold text-slate-500">{active ? money(point.total) : ""}</div>
              <div className="flex h-[180px] w-full items-end">
                <div
                  className={cn(
                    "w-full rounded-t-[10px] transition-all",
                    active
                      ? "bg-[linear-gradient(180deg,#0ea5e9_0%,#14b8a6_100%)] shadow-[0_8px_24px_rgba(20,184,166,0.18)]"
                      : "bg-slate-200/70"
                  )}
                  style={{ height: `${height}px` }}
                  title={`Día ${point.label}: ${money(point.total)}`}
                />
              </div>
              <div className="text-[11px] font-semibold text-slate-600">{point.label}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function VoucherRowsTable({
  vouchers,
  pending,
  onReprintTicket,
  onReissue,
  onReprintInvoice,
  onEmitNc,
  onEmitNd,
}: {
  vouchers: FiscalVoucher[];
  pending: boolean;
  onReprintTicket: (voucher: FiscalVoucher) => void;
  onReissue: (voucher: FiscalVoucher) => void;
  onReprintInvoice: (voucher: FiscalVoucher) => void;
  onEmitNc: (id: string) => void;
  onEmitNd: (voucher: FiscalVoucher) => void;
}) {
  return (
    <>
      {vouchers.map((voucher, index) => (
        <tr
          key={voucher.id}
          className={cn(
            "border-t border-slate-200/70 transition hover:bg-sky-50/40",
            index % 2 === 0 ? "bg-white/80" : "bg-slate-50/50"
          )}
        >
          <td className="px-4 py-3">
            <div className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
              {voucherTypeLabel(voucher.voucher_type)}
            </div>
          </td>
          <td className="px-4 py-3 font-mono text-[13px] text-slate-700">
            {voucher.voucher_number > 0 ? `${String(voucher.pos_number).padStart(4, "0")}-${String(voucher.voucher_number).padStart(8, "0")}` : "—"}
          </td>
          <td className="px-4 py-3 text-slate-700">{voucher.buyer_name ?? "Consumidor Final"}</td>
          <td className="px-4 py-3 text-base font-bold text-slate-900">{money(Number(voucher.total))}</td>
          <td className="px-4 py-3 font-mono text-xs text-slate-600">{voucher.cae ?? "—"}</td>
          <td className="px-4 py-3 text-slate-600">{voucher.cae_expires_at ?? "—"}</td>
          <td className="px-4 py-3">
            <span className={cn("inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ring-1", statusTone(voucher.status))}>
              {STATUS_LABELS[voucher.status] ?? voucher.status}
            </span>
          </td>
          <td className="px-4 py-3">
            <span
              className={cn(
                "inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ring-1",
                voucher.environment === "prod"
                  ? "bg-sky-100 text-sky-700 ring-sky-200"
                  : "bg-violet-100 text-violet-700 ring-violet-200"
              )}
            >
              {voucher.environment === "prod" ? "Prod" : "Test"}
            </span>
          </td>
          <td className="px-4 py-3">
            <div className="flex justify-end gap-2">
              <VoucherRetry voucher={voucher} pending={pending} onReissue={onReissue} />
              {voucher.status === "approved" && voucher.cae && (
                <VoucherApprovedActions
                  voucher={voucher}
                  pending={pending}
                  onReprintTicket={onReprintTicket}
                  onReprintInvoice={onReprintInvoice}
                  onEmitNc={onEmitNc}
                  onEmitNd={onEmitNd}
                />
              )}
            </div>
          </td>
        </tr>
      ))}
    </>
  );
}

function VoucherMobileCards({
  vouchers,
  pending,
  onReprintTicket,
  onReissue,
  onReprintInvoice,
  onEmitNc,
  onEmitNd,
}: {
  vouchers: FiscalVoucher[];
  pending: boolean;
  onReprintTicket: (voucher: FiscalVoucher) => void;
  onReissue: (voucher: FiscalVoucher) => void;
  onReprintInvoice: (voucher: FiscalVoucher) => void;
  onEmitNc: (id: string) => void;
  onEmitNd: (voucher: FiscalVoucher) => void;
}) {
  return (
    <div className="grid gap-3">
      {vouchers.map((voucher) => {
        const approved = voucher.status === "approved" && Boolean(voucher.cae);
        const number = voucher.voucher_number > 0 ? `${String(voucher.pos_number).padStart(4, "0")}-${String(voucher.voucher_number).padStart(8, "0")}` : "—";
        return (
          <article key={`mobile-${voucher.id}`} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700">{voucherTypeLabel(voucher.voucher_type)}</span>
                  <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1", statusTone(voucher.status))}>{STATUS_LABELS[voucher.status] ?? voucher.status}</span>
                </div>
                <div className="mt-2 font-mono text-xs font-semibold text-slate-600">{number}</div>
              </div>
              <div className="text-right">
                <div className="text-xl font-black tracking-tight text-slate-900">{money(Number(voucher.total))}</div>
                <div className="mt-1 text-[11px] text-slate-500">{formatDateLabel(voucher.issue_date)}</div>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl bg-slate-50 p-3 text-xs">
              <div><div className="text-[10px] font-semibold uppercase text-slate-400">Cliente</div><div className="mt-1 truncate font-semibold text-slate-700">{voucher.buyer_name ?? "Consumidor Final"}</div></div>
              <div><div className="text-[10px] font-semibold uppercase text-slate-400">Ambiente</div><div className={cn("mt-1 font-semibold", voucher.environment === "prod" ? "text-sky-700" : "text-violet-700")}>{voucher.environment === "prod" ? "Producción" : "Prueba"}</div></div>
              <div><div className="text-[10px] font-semibold uppercase text-slate-400">CAE</div><div className="mt-1 truncate font-mono text-slate-700">{voucher.cae ?? "Pendiente"}</div></div>
              <div><div className="text-[10px] font-semibold uppercase text-slate-400">Vencimiento</div><div className="mt-1 font-semibold text-slate-700">{voucher.cae_expires_at ?? "—"}</div></div>
            </div>

            {approved ? (
              <VoucherApprovedActions
                voucher={voucher}
                pending={pending}
                onReprintTicket={onReprintTicket}
                onReprintInvoice={onReprintInvoice}
                onEmitNc={onEmitNc}
                onEmitNd={onEmitNd}
                mobile
              />
            ) : (
              <VoucherRetry voucher={voucher} pending={pending} onReissue={onReissue} mobile />
            )}
          </article>
        );
      })}
    </div>
  );
}

const voucherActionStyle = "h-9 rounded-lg px-3 text-xs font-semibold motion-reduce:transition-none";
const voucherTicketStyle = "border-sky-700 bg-sky-700 text-white shadow-sm hover:border-sky-800 hover:bg-sky-800 dark:border-sky-500 dark:bg-sky-600 dark:hover:bg-sky-700";
const voucherPrintStyle = "border-indigo-200 bg-white text-indigo-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-900 dark:border-indigo-400/30 dark:bg-indigo-500/10 dark:text-indigo-200 dark:hover:bg-indigo-500/20 dark:hover:text-indigo-100";

function VoucherApprovedActions({
  voucher,
  pending,
  onReprintTicket,
  onReprintInvoice,
  onEmitNc,
  onEmitNd,
  mobile = false,
}: {
  voucher: FiscalVoucher;
  pending: boolean;
  onReprintTicket: (voucher: FiscalVoucher) => void;
  onReprintInvoice: (voucher: FiscalVoucher) => void;
  onEmitNc: (id: string) => void;
  onEmitNd: (voucher: FiscalVoucher) => void;
  mobile?: boolean;
}) {
  const supportsNotes = voucher.voucher_type === 11 || voucher.voucher_type === 6;
  const buttonClass = cn(voucherActionStyle, mobile && "h-11 px-2");
  return (
    <div role="group" aria-label="Acciones del comprobante" className={cn(
      mobile ? "mt-3 grid grid-cols-2 gap-2" : "flex items-center gap-2"
    )}>
      <Button type="button" size="sm" className={cn(buttonClass, voucherTicketStyle)} onClick={() => onReprintTicket(voucher)}>
        <Receipt className="size-4" aria-hidden="true" />
        Ver ticket
      </Button>
      <Button type="button" size="sm" variant="outline" className={cn(buttonClass, voucherPrintStyle)}
        onClick={() => onReprintInvoice(voucher)}>
        <Printer className="size-4" aria-hidden="true" />
        Imprimir factura
      </Button>
      {supportsNotes && (
        <div className={cn(
          "flex gap-1.5",
          mobile ? "col-span-2 grid grid-cols-2 gap-2 border-t pt-2" : "ml-1 border-l border-slate-200/90 pl-2 dark:border-slate-700"
        )}>
          <Button type="button" size="sm" variant="outline" title="Emitir nota de débito" aria-label="Emitir nota de débito"
            disabled={pending} onClick={() => onEmitNd(voucher)}
            className={cn(buttonClass, "border-amber-200 bg-amber-50/75 text-amber-900 hover:bg-amber-100 hover:text-amber-950 dark:border-amber-400/25 dark:bg-amber-400/10 dark:text-amber-200 dark:hover:bg-amber-400/20 dark:hover:text-amber-100")}>
            <Plus className="size-4" aria-hidden="true" />
            {mobile ? "Nota de débito" : "ND"}
          </Button>
          <Button type="button" size="sm" variant="outline" title="Emitir nota de crédito" aria-label="Emitir nota de crédito"
            disabled={pending} onClick={() => onEmitNc(voucher.id)}
            className={cn(buttonClass, "border-violet-200 bg-violet-50/75 text-violet-800 hover:bg-violet-100 hover:text-violet-950 dark:border-violet-400/25 dark:bg-violet-400/10 dark:text-violet-200 dark:hover:bg-violet-400/20 dark:hover:text-violet-100")}>
            <RotateCcw className="size-4" aria-hidden="true" />
            {mobile ? "Nota de crédito" : "NC"}
          </Button>
        </div>
      )}
    </div>
  );
}

function VoucherRetry({ voucher, pending, onReissue, mobile = false }: {
  voucher: FiscalVoucher;
  pending: boolean;
  mobile?: boolean;
  onReissue: (voucher: FiscalVoucher) => void;
}) {
  if (canReissueFiscalVoucher(voucher)) {
    return (
      <Button type="button" variant="outline" size="sm" disabled={pending} onClick={() => onReissue(voucher)}>
        <RotateCcw className="size-3.5" />
        Reemitir
      </Button>
    );
  }
  if ((voucher.status === "rejected" || voucher.status === "pending") && voucher.rejection_reason) {
    const attempt = (voucher.afip_result as { retryAttempt?: { posNumber: number; voucherNumber: number } } | null)?.retryAttempt;
    return (
      <span className="text-xs text-muted-foreground" title={voucher.rejection_reason}>
        Verificar en ARCA{attempt ? ` · PV ${attempt.posNumber} / N.º ${attempt.voucherNumber}` : ""}
      </span>
    );
  }
  return null;
}

function FileTextIcon() {
  return <FileText className="size-4" />;
}

export { FileTextIcon };
