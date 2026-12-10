"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { shouldCelebrateOnboardingAfterSale } from "@/app/app/(main)/onboarding/actions";
import { ONBOARDING_GUIDE_TOTAL_STEPS } from "@/app/app/(main)/onboarding/onboarding-guide-constants";
import { OnboardingSpotlight } from "@/app/app/(main)/onboarding/onboarding-spotlight";
import { checkoutSale, closeServiceOrder, getTodayDeliveryOrders, quickUpdateProductStock, saveServiceOrder, updateTableOrderStatus, updateDeliveryOrderStatus, validateCartStock } from "@/app/app/(main)/pos/actions";
import type { CartStockConflict, TodayDeliveryOrderRow } from "@/app/app/(main)/pos/actions";
import { CartPanel } from "@/app/app/(main)/pos/components/CartPanel";
import { POSLayout } from "@/app/app/(main)/pos/components/POSLayout";
import { SalonView } from "@/app/app/(main)/pos/components/SalonView";
import { DeliveryKanban } from "@/app/app/(main)/pos/components/DeliveryKanban";
import { DeliveryHistoryTable } from "@/app/app/(main)/pos/components/DeliveryHistoryTable";
import { DeliveryOrderModal } from "@/app/app/(main)/pos/components/DeliveryOrderModal";
import type { DeliveryOrderFields } from "@/app/app/(main)/pos/components/DeliveryOrderModal";
import { PaymentModal } from "@/app/app/(main)/pos/components/payment-modal";
import { HeldSalesModal } from "@/app/app/(main)/pos/components/held-sales-modal";
import { StockProtectionModal } from "@/app/app/(main)/pos/components/stock-protection-modal";
import {
  deleteHeldSale,
  holdSale,
  listHeldSales,
  takeHeldSale,
  type HeldSaleRow,
} from "@/app/app/(main)/pos/held-sales-actions";
import { ProductGrid } from "@/app/app/(main)/pos/components/product-grid";
import { SearchBar } from "@/app/app/(main)/pos/components/SearchBar";
import { TableOrderView } from "@/app/app/(main)/pos/components/TableOrderView";
import { BarcodeScanner } from "@/components/BarcodeScanner";
import { useCart, type CartItem } from "@/app/app/(main)/pos/hooks/use-cart";
import { useProducts, type PosProduct } from "@/app/app/(main)/pos/hooks/use-products";
import { parseScaleBarcode } from "@/app/app/(main)/pos/utils/scale-barcode";
import { beep } from "@/app/app/(main)/pos/utils/beep";
import { buildPaymentLabelMap, sortPaymentMethods, type BusinessPaymentMethodRow } from "@/lib/business-payment-methods";
import { formatSaleTicketPlainText, printTicket as printTicketInBrowser } from "@/lib/ticket-utils";
import { printFiscalVoucherTicket } from "@/lib/fiscal-ticket-utils";
import { normalizeScaleCode, type ScaleBarcodeMode } from "@/lib/scale-barcode";
import { isAndroidUserAgent, printTicket as printTicketRawBt } from "@/utils/printTicket";
import { useIsMobilePos } from "@/hooks/use-is-mobile-pos";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { BusinessType } from "@/lib/business-types";
import { cn } from "@/lib/utils";
import { ArrowLeft, Bike, CheckCircle2, ChevronDown, Columns3, DollarSign, Grid2X2, History, List, NotebookPen, Plus, Save, ScanLine, Store, Tags, UtensilsCrossed } from "lucide-react";
import type { QuickSaleCategoryRow } from "@/app/app/(main)/settings/quick-sale-categories-manager";
import { voucherTypeLabel, type FiscalCustomerData, type FiscalTaxDetails, type TaxCondition } from "@/features/billing/types";

export { type PosProduct } from "@/app/app/(main)/pos/hooks/use-products";

export type PosCustomerCredit = {
  id: string;
  name: string;
  /** Límite máximo de deuda permitido. */
  credit_limit: number;
  /** Deuda actual (compras CC − cobros). */
  balance: number;
  /** Saldo disponible para nuevas compras a cuenta: límite − deuda. */
  available_to_spend: number;
};

type PosBusinessInfo = {
  name: string;
  address: string | null;
  phone: string | null;
  cuit: string | null;
  iibb: string | null;
  activity_start_date: string | null;
  ticket_header: string | null;
  ticket_footer: string | null;
} | null;

export type PosDecodeResult =
  | { ok: false }
  | { ok: true; addedName: string; productId: string; soldByWeight: boolean };

type CheckoutPromotion = {
  name: string;
  percent: number;
  amount: number;
  total_before: number;
  total_after: number;
};

type GastronomyConfig = {
  counterEnabled: boolean;
  deliveryEnabled: boolean;
  tablesEnabled: boolean;
};

type GastronomyTable = {
  id: string;
  name: string;
  active: boolean;
};

type ServiceOrder = {
  id: string;
  type: "delivery" | "table";
  status: string;
  table_id: string | null;
  customer_name: string | null;
  customer_phone: string | null;
  delivery_address: string | null;
  notes: string | null;
  created_at?: string | null;
  service_order_items: Array<{
    product_id: string | null;
    name: string;
    quantity: number;
    unit_price: number;
  }> | null;
};

type PosFiscalConfig = {
  isActive: boolean;
  taxCondition: TaxCondition;
  billingMode: "per_sale" | "consolidated";
  facturaAEnabled: boolean;
  documentOutputMode: "ticket" | "factura";
} | null;

export function PosClient({
  products,
  business,
  businessType = "retail",
  cashOpen = false,
  paymentMethodConfig,
  scaleBarcodeMode = "weight",
  posCustomers = [],
  mercadoPagoQrReady = false,
  fiscalConfig = null,
  quickSaleCategories = [],
  gastronomyConfig = { counterEnabled: true, deliveryEnabled: false, tablesEnabled: false },
  gastronomyTables = [],
  serviceOrders = [],
  guidePosStep = false,
  canEditStock = false,
}: {
  products: PosProduct[];
  business: PosBusinessInfo;
  businessType?: BusinessType;
  cashOpen?: boolean;
  paymentMethodConfig: BusinessPaymentMethodRow[];
  scaleBarcodeMode?: ScaleBarcodeMode;
  /** Lista para ventas en cuenta corriente (incluye límite y saldo disponible). */
  posCustomers?: PosCustomerCredit[];
  mercadoPagoQrReady?: boolean;
  fiscalConfig?: PosFiscalConfig;
  quickSaleCategories?: QuickSaleCategoryRow[];
  gastronomyConfig?: GastronomyConfig;
  gastronomyTables?: GastronomyTable[];
  serviceOrders?: ServiceOrder[];
  /** Recorrido inicial: foco en escaneo/búsqueda y luego Cobrar. */
  guidePosStep?: boolean;
  canEditStock?: boolean;
}) {
  const router = useRouter();
  const isMobilePos = useIsMobilePos();
  const searchRef = React.useRef<HTMLInputElement | null>(null);
  const lastAutoProcessedQueryRef = React.useRef<string>("");
  const searchGuideRef = React.useRef<HTMLDivElement>(null);
  const cartPanelGuideRef = React.useRef<HTMLDivElement>(null);
  const cobrarGuideRef = React.useRef<HTMLDivElement>(null);
  const [pending, startTransition] = React.useTransition();
  const [paymentOpen, setPaymentOpen] = React.useState(false);
  const [heldSalesOpen, setHeldSalesOpen] = React.useState(false);
  const [heldSalesLoading, setHeldSalesLoading] = React.useState(false);
  const [heldSales, setHeldSales] = React.useState<HeldSaleRow[]>([]);
  const [saleSuccess, setSaleSuccess] = React.useState<{
    total: number;
    paymentLabel: string;
    saleId: string;
  } | null>(null);
  const [scannerOpen, setScannerOpen] = React.useState(false);
  const [serviceMode, setServiceMode] = React.useState<"counter" | "delivery" | "tables">(() => {
    if (businessType !== "gastronomy") return "counter";
    if (gastronomyConfig.counterEnabled) return "counter";
    if (gastronomyConfig.deliveryEnabled) return "delivery";
    if (gastronomyConfig.tablesEnabled) return "tables";
    return "counter";
  });
  const [selectedTableId, setSelectedTableId] = React.useState<string | null>(null);
  const [serviceOrdersState, setServiceOrdersState] = React.useState<ServiceOrder[]>(serviceOrders);
  const [activeOrderId, setActiveOrderId] = React.useState<string | null>(null);
  const [deliveryModalOpen, setDeliveryModalOpen] = React.useState(false);
  const [deliveryViewMode, setDeliveryViewMode] = React.useState<"kanban" | "history">("kanban");
  const [deliveryHistory, setDeliveryHistory] = React.useState<TodayDeliveryOrderRow[]>([]);
  const [deliveryHistoryLoading, setDeliveryHistoryLoading] = React.useState(false);
  const [deliveryName, setDeliveryName] = React.useState("");
  const [deliveryPhone, setDeliveryPhone] = React.useState("");
  const [deliveryAddress, setDeliveryAddress] = React.useState("");
  const [serviceNotes, setServiceNotes] = React.useState("");
  const [serviceStatus, setServiceStatus] = React.useState<string>("delivery_new");
  const [notesModalOpen, setNotesModalOpen] = React.useState(false);
  const [quickSaleCategoryId, setQuickSaleCategoryId] = React.useState<string>(quickSaleCategories[0]?.id ?? "");
  const [quickSaleAmount, setQuickSaleAmount] = React.useState("");
  const quickSaleAmountRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (!saleSuccess) return;
    const timeoutId = window.setTimeout(() => {
      setSaleSuccess(null);
      window.setTimeout(() => searchRef.current?.focus(), 0);
    }, 1000);
    return () => window.clearTimeout(timeoutId);
  }, [saleSuccess]);

  /** When set, auto-open payment once cart loads for this table. */
  const [pendingPaymentForTable, setPendingPaymentForTable] = React.useState(false);

  const cart = useCart();
  // Destructure stable useCallback refs so useEffects don't depend on the
  // plain object that useCart() recreates on every render.
  const { clear: cartClear, replace: cartReplace } = cart;

  const [stockOverrides, setStockOverrides] = React.useState<Record<string, number>>({});
  const effectiveProducts = React.useMemo(() => products.map((product) => {
    const override = stockOverrides[product.id];
    if (override === undefined) return product;
    return product.sold_by_weight ? { ...product, stock_decimal: override } : { ...product, stock: override };
  }), [products, stockOverrides]);
  const prod = useProducts(effectiveProducts);
  const [stockRequest, setStockRequest] = React.useState<{ product: PosProduct; requestedQuantity: number } | null>(null);
  const [stockUpdating, setStockUpdating] = React.useState(false);
  const consumeLocalStockAfterSale = React.useCallback((soldItems: CartItem[]) => {
    const soldByProduct = new Map<string, number>();
    for (const item of soldItems) {
      if (!item.product_id) continue;
      soldByProduct.set(item.product_id, (soldByProduct.get(item.product_id) ?? 0) + Number(item.quantity));
    }
    if (soldByProduct.size === 0) return;
    setStockOverrides((current) => {
      const next = { ...current };
      for (const [productId, soldQuantity] of soldByProduct) {
        const product = effectiveProducts.find((entry) => entry.id === productId);
        if (!product) continue;
        const available = product.sold_by_weight ? product.stock_decimal : product.stock;
        const remaining = Math.max(0, Math.round((available - soldQuantity + Number.EPSILON) * 1_000_000) / 1_000_000);
        next[productId] = remaining;
      }
      return next;
    });
  }, [effectiveProducts]);
  const applyStockConflictsToCart = React.useCallback((conflicts: CartStockConflict[]) => {
    setStockOverrides((current) => {
      const next = { ...current };
      for (const conflict of conflicts) next[conflict.productId] = conflict.available;
      return next;
    });
    setPaymentOpen(false);

    const firstConflict = conflicts[0];
    const conflictedProduct = firstConflict
      ? effectiveProducts.find((product) => product.id === firstConflict.productId)
      : null;
    if (firstConflict && conflictedProduct) {
      setStockRequest({
        product: firstConflict.soldByWeight
          ? { ...conflictedProduct, stock_decimal: firstConflict.available }
          : { ...conflictedProduct, stock: firstConflict.available },
        requestedQuantity: firstConflict.requested,
      });
    }

    const details = conflicts
      .slice(0, 3)
      .map((conflict) => `${conflict.name}: pediste ${conflict.requested}, quedan ${conflict.available}`)
      .join(" · ");
    const extra = conflicts.length > 3 ? ` · y ${conflicts.length - 3} producto(s) más` : "";
    toast.warning("El stock cambió en otra caja", {
      description: `${details}${extra}. El pedido sigue en el carrito. Podés actualizar el stock ahora o corregir la cantidad.`,
      duration: 9000,
    });
  }, [effectiveProducts]);
  const focusScannerAfterSale = React.useCallback(() => {
    window.setTimeout(() => {
      searchRef.current?.focus({ preventScroll: true });
      searchRef.current?.select();
    }, 0);
  }, []);
  const [productViewMode, setProductViewMode] = React.useState<"grid" | "list">("grid");
  React.useEffect(() => {
    const saved = window.localStorage.getItem("pos-product-view-mode");
    if (saved !== "grid" && saved !== "list") return;
    const id = window.setTimeout(() => setProductViewMode(saved), 0);
    return () => window.clearTimeout(id);
  }, []);
  const changeProductViewMode = React.useCallback((mode: "grid" | "list") => {
    setProductViewMode(mode);
    window.localStorage.setItem("pos-product-view-mode", mode);
  }, []);
  const catalogMode = businessType === "fashion" || businessType === "gastronomy";
  const {
    query,
    setQuery,
    selectedCategory,
    setSelectedCategory,
    selectedSize,
    setSelectedSize,
    categories,
    sizes,
    filteredCount,
    visible,
    paginated,
    page: productPage,
    totalPages: productTotalPages,
    pageSize: productPageSize,
    setPage: setProductPage,
    visibleCount,
    loadMore,
    findByBarcodeOrName,
  } = prod;

  const activePaymentMethods = React.useMemo(
    () => sortPaymentMethods(paymentMethodConfig.filter((m) => m.is_active)),
    [paymentMethodConfig]
  );
  const paymentLabelMap = React.useMemo(() => buildPaymentLabelMap(paymentMethodConfig), [paymentMethodConfig]);
  const defaultPaymentMethod = activePaymentMethods[0]?.method_code ?? "cash";
  const [selectedPaymentMethod, setSelectedPaymentMethod] = React.useState(defaultPaymentMethod);
  const [issueFiscal, setIssueFiscal] = React.useState(Boolean(fiscalConfig?.isActive));

  const refreshHeldSales = React.useCallback(async () => {
    setHeldSalesLoading(true);
    try {
      const res = await listHeldSales();
      if ("error" in res) {
        toast.error("No se pudieron cargar las ventas en espera", { description: res.error });
        return;
      }
      setHeldSales(res.rows);
    } finally {
      setHeldSalesLoading(false);
    }
  }, []);

  const putCurrentSaleOnHold = React.useCallback(async () => {
    if (cart.items.length === 0) return;
    const res = await holdSale({ items: cart.items, total: cart.total, paymentMethod: selectedPaymentMethod });
    if ("error" in res) {
      toast.error("No se pudo poner la venta en espera", { description: res.error });
      return;
    }
    cartClear();
    toast.success("Venta puesta en espera");
    await refreshHeldSales();
  }, [cart.items, cart.total, cartClear, refreshHeldSales, selectedPaymentMethod]);

  const openHeldSales = React.useCallback(() => {
    setHeldSalesOpen(true);
    void refreshHeldSales();
  }, [refreshHeldSales]);

  const resumeHeldSale = React.useCallback(async (row: HeldSaleRow) => {
    if (cart.items.length > 0) {
      toast.error("El carrito actual no está vacío", {
        description: "Ponelo en espera o terminalo antes de retomar otra venta.",
      });
      return;
    }
    const res = await takeHeldSale(row.id);
    if ("error" in res) {
      toast.error("No se pudo retomar la venta", { description: res.error });
      return;
    }
    cartReplace(res.sale.items);
    if (res.sale.payment_method && activePaymentMethods.some((m) => m.method_code === res.sale.payment_method)) {
      setSelectedPaymentMethod(res.sale.payment_method);
    }
    setHeldSales((current) => current.filter((item) => item.id !== row.id));
    setHeldSalesOpen(false);
    toast.success(`${res.sale.label} retomada`);
  }, [activePaymentMethods, cart.items.length, cartReplace]);

  const removeHeldSale = React.useCallback(async (row: HeldSaleRow) => {
    if (!window.confirm(`¿Eliminar ${row.label}? Esta acción no se puede deshacer.`)) return;
    const res = await deleteHeldSale(row.id);
    if ("error" in res) {
      toast.error("No se pudo eliminar", { description: res.error });
      return;
    }
    setHeldSales((current) => current.filter((item) => item.id !== row.id));
  }, []);
  const numpadPaymentArmedRef = React.useRef(false);
  const gastronomyModes = React.useMemo(
    () =>
      [
        gastronomyConfig.counterEnabled ? { id: "counter" as const, label: "Mostrador", icon: Store } : null,
        gastronomyConfig.deliveryEnabled ? { id: "delivery" as const, label: "Delivery", icon: Bike } : null,
        gastronomyConfig.tablesEnabled ? { id: "tables" as const, label: "Mesas", icon: UtensilsCrossed } : null,
      ].filter(Boolean) as Array<{ id: "counter" | "delivery" | "tables"; label: string; icon: typeof Store }>,
    [gastronomyConfig]
  );
  const selectedTableName = gastronomyTables.find((table) => table.id === selectedTableId)?.name ?? null;
  const activeServiceOrder = React.useMemo(
    () => serviceOrdersState.find((order) => order.id === activeOrderId) ?? null,
    [serviceOrdersState, activeOrderId]
  );
  const deliveryOrders = React.useMemo(
    () =>
      serviceOrdersState.filter(
        (order) => order.type === "delivery" && order.status !== "delivery_closed"
      ),
    [serviceOrdersState]
  );
  const tableOrdersByTableId = React.useMemo(() => {
    const map = new Map<string, ServiceOrder>();
    for (const order of serviceOrdersState) {
      if (order.type === "table" && order.table_id) {
        map.set(order.table_id, order);
      }
    }
    return map;
  }, [serviceOrdersState]);
  const cartContextLabel =
    businessType !== "gastronomy"
      ? null
      : serviceMode === "counter"
        ? "Venta por mostrador"
        : serviceMode === "delivery"
          ? "Pedido delivery"
          : selectedTableName
            ? `Pedido en ${selectedTableName}`
            : "Elegí una mesa para tomar el pedido";

  const hasMore = visibleCount < filteredCount;

  const parseQuickSaleAmount = React.useCallback((value: string) => {
    const normalized = value.replace(",", ".").replace(/[^0-9.]/g, "");
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : 0;
  }, []);

  const addProduct = React.useCallback(
    (p: PosProduct, opts?: { silentToast?: boolean; quantity?: number }) => {
      const currentQuantity = cart.items.find((item) => item.product_id === p.id)?.quantity ?? 0;
      const quantityToAdd = opts?.quantity ?? (p.sold_by_weight ? 0.05 : 1);
      const requestedQuantity = Math.round((currentQuantity + quantityToAdd + Number.EPSILON) * 1_000_000) / 1_000_000;
      const availableStock = p.sold_by_weight ? p.stock_decimal : p.stock;
      if (requestedQuantity > availableStock + 0.000001) {
        setQuery("");
        setStockRequest({ product: p, requestedQuantity });
        toast.warning("Stock insuficiente", { description: `${p.name}: disponible ${availableStock}, solicitado ${requestedQuantity}` });
        return false;
      }
      cart.add(p, { quantity: quantityToAdd });
      beep();
      setQuery("");
      if (!opts?.silentToast) {
        toast.success("Agregado", { description: p.name, duration: 900 });
      }

      const shouldAutoFocusInputs = !(isMobilePos && scannerOpen);

      if (p.sold_by_weight) {
        setTimeout(() => {
          if (!shouldAutoFocusInputs) return;
          const input = document.getElementById(`qty-input-${p.id}`) as HTMLInputElement;
          if (input) {
            input.focus();
            input.select();
          }
        }, 50);
      } else if (shouldAutoFocusInputs && !isMobilePos) {
        searchRef.current?.focus();
      }
      return true;
    },
    [cart, isMobilePos, scannerOpen, setQuery]
  );

  const requestCartQuantity = React.useCallback((lineId: string, requestedQuantity: number) => {
    const item = cart.items.find((entry) => entry.line_id === lineId);
    if (!item || !item.product_id) { cart.setQty(lineId, requestedQuantity); return; }
    const product = effectiveProducts.find((entry) => entry.id === item.product_id);
    if (!product) { cart.setQty(lineId, requestedQuantity); return; }
    const availableStock = product.sold_by_weight ? product.stock_decimal : product.stock;
    if (requestedQuantity > availableStock + 0.000001) {
      setStockRequest({ product, requestedQuantity });
      toast.warning("Stock insuficiente", { description: `${product.name}: disponible ${availableStock}, solicitado ${requestedQuantity}` });
      return;
    }
    cart.setQty(lineId, requestedQuantity);
  }, [cart, effectiveProducts]);

  const increaseCartItem = React.useCallback((item: CartItem) => {
    requestCartQuantity(item.line_id, item.quantity + (item.sold_by_weight ? 0.05 : 1));
  }, [requestCartQuantity]);

  const saveQuickStock = React.useCallback(async (nextStock: number) => {
    if (!stockRequest) return;
    setStockUpdating(true);
    try {
      const result = await quickUpdateProductStock({ productId: stockRequest.product.id, stock: nextStock });
      const savedStock = result.soldByWeight ? result.stockDecimal : result.stock;
      setStockOverrides((current) => ({ ...current, [result.productId]: savedStock }));
      const existing = cart.items.find((item) => item.product_id === result.productId);
      if (existing) cart.setQty(existing.line_id, stockRequest.requestedQuantity);
      else cart.add(stockRequest.product, { quantity: stockRequest.requestedQuantity });
      beep();
      toast.success("Stock actualizado", { description: `${stockRequest.product.name}: ${savedStock}` });
      setStockRequest(null);
    } catch (error) {
      const message = error instanceof Error ? error.message : "No se pudo actualizar el stock";
      toast.error("No se pudo actualizar el stock", { description: message === "forbidden_edit_stock" ? "No tenés permiso para editar stock." : message });
    } finally { setStockUpdating(false); }
  }, [cart, stockRequest]);

  const addQuickSaleToCart = React.useCallback(() => {
    const category = quickSaleCategories.find((row) => row.id === quickSaleCategoryId) ?? null;
    const amount = parseQuickSaleAmount(quickSaleAmount);

    if (!category) {
      toast.error("Elegí un rubro");
      return;
    }
    if (amount <= 0) {
      toast.error("Ingresá un importe válido");
      return;
    }

    cart.addQuickSale({
      categoryId: category.id,
      categoryName: category.name,
      amount,
    });
    beep();
    toast.success("Rubro agregado", {
      description: `${category.name} · $${amount.toFixed(2)}`,
      duration: 900,
    });
    setQuickSaleAmount("");
    window.setTimeout(() => quickSaleAmountRef.current?.focus(), 0);
  }, [cart, parseQuickSaleAmount, quickSaleAmount, quickSaleCategoryId, quickSaleCategories]);

  const loadOrderIntoCart = React.useCallback(
    (order: ServiceOrder | null) => {
      cartReplace(
        (order?.service_order_items ?? []).map((item) => ({
          line_id: item.product_id ? item.product_id : `manual:${item.name}`,
          product_id: item.product_id,
          name: item.name,
          sold_by_weight: false,
          unit_price: item.unit_price,
          quantity: item.quantity,
        }))
      );
    },
    [cartReplace]
  );

  const procesarCodigo = React.useCallback(
    (raw: string, opts?: { silentToast?: boolean }): PosDecodeResult => {
      const q = raw.replace(/\s+/g, "").trim();
      if (!q) return { ok: false };

      const found = findByBarcodeOrName(q);
      if (found) {
        const added = addProduct(found, { silentToast: opts?.silentToast });
        if (!added) return { ok: false };
        if (typeof console !== "undefined") console.log("[POS] Código procesado:", q);
        return {
          ok: true,
          addedName: found.name,
          productId: found.id,
          soldByWeight: found.sold_by_weight,
        };
      }

      const candidateModes: Array<"weight" | "price"> =
        scaleBarcodeMode === "both" ? ["weight", "price"] : [scaleBarcodeMode];
      for (const candidateMode of candidateModes) {
        const parsed = parseScaleBarcode(q, candidateMode);
        if (!parsed) continue;
        const byScaleCode = effectiveProducts.find(
          (p) => normalizeScaleCode(p.scale_code) === normalizeScaleCode(parsed.scaleCode)
        );
        const quantityKg =
          parsed.mode === "weight"
            ? parsed.value
            : byScaleCode && byScaleCode.price > 0
              ? Math.round(((parsed.value / byScaleCode.price) + Number.EPSILON) * 1000) / 1000
              : 0;

        if (byScaleCode && byScaleCode.sold_by_weight && quantityKg > 0) {
          const added = addProduct(byScaleCode, { quantity: quantityKg, silentToast: true });
          if (!added) return { ok: false };
          if (!opts?.silentToast) {
            toast.success("Producto agregado", {
              description: `${byScaleCode.name} · ${quantityKg} kg`,
            });
          }
          setQuery("");
          if (typeof console !== "undefined") console.log("[POS] Código procesado (balanza):", q, { mode: parsed.mode, quantityKg });
          return {
            ok: true,
            addedName: `${byScaleCode.name} · ${quantityKg} kg`,
            productId: byScaleCode.id,
            soldByWeight: true,
          };
        }
      }

      setQuery(raw.trim());
      toast.error("No se encontró el producto");
      return { ok: false };
    },
    [addProduct, findByBarcodeOrName, effectiveProducts, scaleBarcodeMode, setQuery]
  );

  const onSearchKeyDown = React.useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      void procesarCodigo(query);
    },
    [procesarCodigo, query]
  );

  React.useEffect(() => {
    const raw = query.trim();
    const normalized = raw.replace(/\s+/g, "");
    if (!normalized) {
      lastAutoProcessedQueryRef.current = "";
      return;
    }

    if (!/^\d+$/.test(normalized)) return;
    if (lastAutoProcessedQueryRef.current === normalized) return;

    const isScaleBarcode = /^\d{13}$/.test(normalized) && Boolean(
      parseScaleBarcode(normalized, "weight") || parseScaleBarcode(normalized, "price")
    );

    const exactBarcodeMatch = effectiveProducts.some((p) => {
      const barcode = String(p.barcode ?? "").replace(/\s+/g, "");
      return barcode.length >= 8 && barcode === normalized;
    });

    if (!isScaleBarcode && !exactBarcodeMatch) return;

    lastAutoProcessedQueryRef.current = normalized;
    const timer = window.setTimeout(() => {
      procesarCodigo(normalized);
    }, 120);

    return () => window.clearTimeout(timer);
  }, [effectiveProducts, procesarCodigo, query]);

  const getCartQuantityForProduct = React.useCallback(
    (productId: string) => cart.items.find((i) => i.product_id === productId)?.quantity ?? 0,
    [cart.items]
  );

  const onAdjustCartQuantityFromScanner = React.useCallback(
    (productId: string, direction: "inc" | "dec") => {
      const item = cart.items.find((i) => i.product_id === productId);
      if (!item) return;
      if (direction === "inc") {
        increaseCartItem(item);
        return;
      }
      if (item.sold_by_weight) {
        if (item.quantity <= 0.051) return;
      } else if (item.quantity <= 1) {
        return;
      }
      cart.dec(item);
    },
    [cart, increaseCartItem]
  );

  const onAdvanceKanbanStatus = React.useCallback(
    async (tableId: string, orderId: string, nextStatus: "occupied" | "preparing" | "served") => {
      try {
        await updateTableOrderStatus({ id: orderId, status: nextStatus });
        setServiceOrdersState((prev) =>
          prev.map((order) => (order.id === orderId ? { ...order, status: nextStatus } : order))
        );
        if (tableId === selectedTableId) {
          setServiceStatus(nextStatus);
        }
        toast.success("Estado actualizado");
      } catch (err) {
        toast.error("No se pudo actualizar el estado", {
          description: err instanceof Error ? err.message : "Error",
        });
      }
    },
    [selectedTableId]
  );

  const openPayment = React.useCallback(() => {
    if (cart.items.length === 0) return;
    if (!cashOpen) {
      toast.error("Caja cerrada", {
        description: "Debés abrir un turno de caja para poder vender. Ve a la sección Caja.",
      });
      return;
    }
    if (activePaymentMethods.length === 0) {
      toast.error("Sin medios de pago activos", {
        description: "Activá al menos uno en Configuración → Medios de pago.",
      });
      return;
    }
    setPaymentOpen(true);
  }, [cart.items.length, cashOpen, activePaymentMethods.length]);

  /** Opens the table order modal (clears any pending auto-payment). */
  const onSelectTable = React.useCallback((tableId: string) => {
    setPendingPaymentForTable(false);
    setSelectedTableId(tableId);
  }, []);

  /** Called from SalonView "Cobrar" button — navigate to table then auto-open payment. */
  const onPayTable = React.useCallback((tableId: string) => {
    setSelectedTableId(tableId);
    setPendingPaymentForTable(true);
  }, []);

  /** Opens the table order modal to add more items (served tables). */
  const onEditTableOrder = React.useCallback((tableId: string) => {
    setPendingPaymentForTable(false);
    setSelectedTableId(tableId);
  }, []);

  /** Auto-open payment once the cart loads after onPayTable is called. */
  React.useEffect(() => {
    if (!pendingPaymentForTable) return;
    if (cart.items.length === 0) return;
    setPendingPaymentForTable(false);
    openPayment();
  }, [pendingPaymentForTable, cart.items.length, openPayment]);

  const closePayment = React.useCallback(() => {
    setPaymentOpen(false);
  }, []);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target;
      const isTextEntryTarget =
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          target.closest("textarea, select, [contenteditable='true']") !== null ||
          (target instanceof HTMLInputElement &&
            !["button", "submit", "reset", "checkbox", "radio", "file"].includes(target.type)));
      const paymentNumberMatch = /^(?:Numpad|Digit)([1-9])$/.exec(e.code);
      if (!paymentOpen && paymentNumberMatch) {
        const focusedWeightInput =
          document.activeElement instanceof HTMLElement &&
          document.activeElement.matches("[data-pos-weight-input='true']");
        if (isTextEntryTarget || focusedWeightInput) {
          numpadPaymentArmedRef.current = false;
          return;
        }
        const shortcutIndex = Number(paymentNumberMatch[1]) - 1;
        const shortcutMethod =
          shortcutIndex < activePaymentMethods.length
            ? activePaymentMethods[shortcutIndex]?.method_code
            : shortcutIndex === activePaymentMethods.length
              ? "mixed"
              : null;
        if (shortcutMethod) {
          e.preventDefault();
          e.stopImmediatePropagation();
          setSelectedPaymentMethod(shortcutMethod);
          numpadPaymentArmedRef.current = true;
        }
        return;
      }
      if (!paymentOpen && e.key === "Enter" && numpadPaymentArmedRef.current) {
        if (isTextEntryTarget) {
          numpadPaymentArmedRef.current = false;
          return;
        }
        e.preventDefault();
        e.stopImmediatePropagation();
        numpadPaymentArmedRef.current = false;
        openPayment();
        return;
      }
      if (e.key === "F6") {
        e.preventDefault();
        searchRef.current?.focus();
      }
      if (e.key === "F4") {
        e.preventDefault();
        openPayment();
      }
      if (e.key === "Escape") {
        numpadPaymentArmedRef.current = false;
        if (paymentOpen) {
          e.preventDefault();
          closePayment();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown, { capture: true });
    return () => window.removeEventListener("keydown", onKeyDown, { capture: true });
  }, [activePaymentMethods, closePayment, openPayment, paymentOpen]);

  React.useEffect(() => {
    searchRef.current?.focus();
  }, []);

  React.useEffect(() => {
    if (!quickSaleCategories.length) {
      setQuickSaleCategoryId("");
      return;
    }
    setQuickSaleCategoryId((current) =>
      current && quickSaleCategories.some((row) => row.id === current) ? current : quickSaleCategories[0]!.id
    );
  }, [quickSaleCategories]);

  React.useEffect(() => {
    if (!catalogMode) return;
    if (selectedCategory !== "all") return;
    if (categories.length < 2) return;
    setSelectedCategory(categories[1] ?? "all");
  }, [catalogMode, categories, selectedCategory, setSelectedCategory]);

  React.useEffect(() => {
    if (businessType !== "gastronomy") return;
    if (serviceMode !== "tables") {
      setSelectedTableId(null);
    }
  }, [businessType, serviceMode]);

  React.useEffect(() => {
    if (businessType !== "gastronomy") return;
    if (serviceMode === "counter") {
      setActiveOrderId(null);
      setDeliveryName("");
      setDeliveryPhone("");
      setDeliveryAddress("");
      setServiceNotes("");
      setServiceStatus("delivery_new");
      cartClear();
      return;
    }

    if (serviceMode === "delivery") {
      // Delivery kanban: entering this mode resets to a clean slate.
      // Individual order loading happens when the user opens the modal.
      setActiveOrderId(null);
      setDeliveryName("");
      setDeliveryPhone("");
      setDeliveryAddress("");
      setServiceNotes("");
      setServiceStatus("delivery_new");
      cartClear();
      return;
    }

    if (serviceMode === "tables") {
      if (!selectedTableId) {
        cartClear();
        setActiveOrderId(null);
        setServiceNotes("");
        setServiceStatus("occupied");
        return;
      }
      const order = tableOrdersByTableId.get(selectedTableId) ?? null;
      setActiveOrderId(order?.id ?? null);
      setServiceNotes(order?.notes ?? "");
      setServiceStatus(order?.status ?? "occupied");
      loadOrderIntoCart(order);
    }
  }, [businessType, cartClear, loadOrderIntoCart, selectedTableId, serviceMode, tableOrdersByTableId]);

  const persistCurrentServiceOrder = React.useCallback(async () => {
    if (serviceMode === "counter") return;
    if (serviceMode === "tables" && !selectedTableId) {
      toast.error("Elegí una mesa");
      return;
    }
    if (!cart.items.length) {
      toast.error("Agregá productos al pedido");
      return;
    }
    if (serviceMode === "delivery" && !deliveryName.trim()) {
      toast.error("Completá al menos el nombre del cliente");
      return;
    }

    const payload = {
      id: activeOrderId,
      type: serviceMode === "tables" ? ("table" as const) : ("delivery" as const),
      status:
        serviceMode === "tables"
          ? (((activeOrderId === null ? "occupied" : serviceStatus) || "occupied") as "occupied" | "preparing" | "served")
          : ((serviceStatus || "delivery_new") as "delivery_new" | "delivery_preparing" | "delivery_ready" | "delivery_on_the_way"),
      table_id: serviceMode === "tables" ? selectedTableId : null,
      customer_name: serviceMode === "delivery" ? deliveryName : null,
      customer_phone: serviceMode === "delivery" ? deliveryPhone : null,
      delivery_address: serviceMode === "delivery" ? deliveryAddress : null,
      notes: serviceNotes,
      items: cart.items.map((item) => ({
        product_id: item.product_id,
        name: item.name,
        quantity: item.quantity,
        unit_price: item.unit_price,
      })),
    };

    try {
      const saved = await saveServiceOrder(payload);
      const nextOrder: ServiceOrder = {
        id: (saved as { id: string }).id,
        type: payload.type,
        status: payload.status,
        table_id: payload.table_id ?? null,
        customer_name: payload.customer_name ?? null,
        customer_phone: payload.customer_phone ?? null,
        delivery_address: payload.delivery_address ?? null,
        notes: payload.notes ?? null,
        service_order_items: payload.items,
      };
      setActiveOrderId(nextOrder.id);
      setServiceOrdersState((prev) => {
        const others = prev.filter((order) => order.id !== nextOrder.id && !(nextOrder.type === "table" && order.table_id === nextOrder.table_id));
        return [nextOrder, ...others];
      });
      toast.success(serviceMode === "tables" ? "Pedido de mesa guardado" : "Pedido delivery guardado");
      return true as const;
    } catch (err) {
      toast.error("No se pudo guardar el pedido", { description: err instanceof Error ? err.message : "Error" });
    }
  }, [activeOrderId, cart.items, deliveryAddress, deliveryName, deliveryPhone, selectedTableId, serviceMode, serviceNotes, serviceStatus]);

  /** Opens the delivery modal to create a fresh order. */
  const openNewDeliveryOrder = React.useCallback(() => {
    setActiveOrderId(null);
    setDeliveryName("");
    setDeliveryPhone("");
    setDeliveryAddress("");
    setServiceNotes("");
    setServiceStatus("delivery_new");
    cartClear();
    setDeliveryModalOpen(true);
  }, [cartClear]);

  /** Opens the delivery modal to edit an existing order. */
  const openEditDeliveryOrder = React.useCallback(
    (orderId: string) => {
      const order = serviceOrdersState.find((o) => o.id === orderId) ?? null;
      if (!order) return;
      setActiveOrderId(order.id);
      setDeliveryName(order.customer_name ?? "");
      setDeliveryPhone(order.customer_phone ?? "");
      setDeliveryAddress(order.delivery_address ?? "");
      setServiceNotes(order.notes ?? "");
      setServiceStatus(order.status);
      loadOrderIntoCart(order);
      setDeliveryModalOpen(true);
    },
    [loadOrderIntoCart, serviceOrdersState]
  );

  const closeDeliveryModal = React.useCallback(() => {
    setDeliveryModalOpen(false);
    setActiveOrderId(null);
    setDeliveryName("");
    setDeliveryPhone("");
    setDeliveryAddress("");
    setServiceNotes("");
    setServiceStatus("delivery_new");
    cartClear();
  }, [cartClear]);

  /** Saves a delivery order from the modal with explicit customer fields. */
  const onDeliveryModalSave = React.useCallback(
    async (fields: DeliveryOrderFields) => {
      if (!cart.items.length) {
        toast.error("Agregá productos al pedido");
        return;
      }
      if (!fields.name.trim()) {
        toast.error("Completá al menos el nombre del cliente");
        return;
      }

      const statusForSave = activeOrderId
        ? ((serviceStatus || "delivery_new") as
            | "delivery_new"
            | "delivery_preparing"
            | "delivery_ready"
            | "delivery_on_the_way")
        : "delivery_new";

      const payload = {
        id: activeOrderId,
        type: "delivery" as const,
        status: statusForSave,
        table_id: null,
        customer_name: fields.name,
        customer_phone: fields.phone,
        delivery_address: fields.address,
        notes: fields.notes,
        items: cart.items.map((item) => ({
          product_id: item.product_id,
          name: item.name,
          quantity: item.quantity,
          unit_price: item.unit_price,
        })),
      };

      try {
        const saved = await saveServiceOrder(payload);
        const prior = activeOrderId
          ? serviceOrdersState.find((o) => o.id === activeOrderId) ?? null
          : null;
        const nextOrder: ServiceOrder = {
          id: (saved as { id: string }).id,
          type: "delivery",
          status: statusForSave,
          table_id: null,
          customer_name: fields.name || null,
          customer_phone: fields.phone || null,
          delivery_address: fields.address || null,
          notes: fields.notes || null,
          created_at: prior?.created_at ?? new Date().toISOString(),
          service_order_items: payload.items,
        };

        setServiceOrdersState((prev) => {
          const others = prev.filter((o) => o.id !== nextOrder.id);
          return [nextOrder, ...others];
        });

        setDeliveryModalOpen(false);
        setActiveOrderId(null);
        cartClear();
        toast.success("Pedido delivery guardado");
      } catch (err) {
        toast.error("No se pudo guardar el pedido", {
          description: err instanceof Error ? err.message : "Error",
        });
      }
    },
    [activeOrderId, cart.items, cartClear, serviceOrdersState, serviceStatus]
  );

  /** Advances a delivery order to the next kanban status. */
  const onAdvanceDeliveryStatus = React.useCallback(
    async (orderId: string, nextStatus: string) => {
      try {
        await updateDeliveryOrderStatus({
          id: orderId,
          status: nextStatus as
            | "delivery_new"
            | "delivery_preparing"
            | "delivery_ready"
            | "delivery_on_the_way",
        });
        setServiceOrdersState((prev) =>
          prev.map((order) =>
            order.id === orderId ? { ...order, status: nextStatus } : order
          )
        );
        toast.success("Estado actualizado");
      } catch (err) {
        toast.error("No se pudo actualizar el estado", {
          description: err instanceof Error ? err.message : "Error",
        });
      }
    },
    []
  );

  /** Loads a delivery order's items and opens the payment modal. */
  const onPayDeliveryOrder = React.useCallback(
    (orderId: string) => {
      const order = serviceOrdersState.find((o) => o.id === orderId) ?? null;
      if (!order) return;
      setActiveOrderId(orderId);
      setDeliveryName(order.customer_name ?? "");
      setDeliveryPhone(order.customer_phone ?? "");
      setDeliveryAddress(order.delivery_address ?? "");
      setServiceNotes(order.notes ?? "");
      setServiceStatus(order.status);
      loadOrderIntoCart(order);
      setPendingPaymentForTable(true);
    },
    [loadOrderIntoCart, serviceOrdersState]
  );

  const refreshDeliveryHistory = React.useCallback(async () => {
    setDeliveryHistoryLoading(true);
    try {
      const result = await getTodayDeliveryOrders();
      setDeliveryHistory(result.orders);
    } catch (err) {
      toast.error("No se pudo cargar el historial", {
        description: err instanceof Error ? err.message : "Error",
      });
    } finally {
      setDeliveryHistoryLoading(false);
    }
  }, []);

  const onConfirmPayment = React.useCallback(
    (p: {
      payment_method: string;
      payment_details?: {
        split: Array<{ method: string; amount: number }>;
      };
      cash_received?: number;
      print_ticket?: boolean;
      customer_id?: string | null;
      fiscal_customer?: FiscalCustomerData | null;
      issue_fiscal?: boolean;
    }) => {
      if (cart.items.length === 0) return;

      // RawBT (Android): deep link tras el cobro; no hace falta popup. Resto: ventana para window.print().
      const useRawBt = Boolean(p.print_ticket && isAndroidUserAgent());
      const printWin = p.print_ticket && !useRawBt ? window.open("about:blank", "_blank") : null;

      startTransition(() => {
        (async () => {
          try {
            const stockCheck = await validateCartStock({
              items: cart.items.map((item) => ({
                product_id: item.product_id,
                name: item.name,
                quantity: item.quantity,
              })),
            });
            if (!stockCheck.ok) {
              if (printWin && !printWin.closed) printWin.close();
              applyStockConflictsToCart(stockCheck.conflicts);
              return;
            }

            const paymentDetailsWithCash =
              p.cash_received != null
                ? {
                    ...(p.payment_details ?? {}),
                    cash_received: p.cash_received,
                  }
                : p.payment_details;

            const res = await checkoutSale({
              payment_method: p.payment_method,
              payment_details: paymentDetailsWithCash,
              cash_received: p.cash_received,
              customer_id: p.customer_id ?? null,
              fiscal_customer: p.fiscal_customer ?? null,
              issue_fiscal: p.issue_fiscal !== false,
              items: cart.items.map((it) => ({
                product_id: it.product_id,
                name: it.name,
                quantity: it.quantity,
                unit_price: it.unit_price,
              })),
            });
            if (!res.success) {
              if (printWin && !printWin.closed) printWin.close();
              applyStockConflictsToCart(res.conflicts);
              return;
            }

            if (activeOrderId && (serviceMode === "delivery" || serviceMode === "tables")) {
              await closeServiceOrder({ id: activeOrderId });
              setServiceOrdersState((prev) => prev.filter((order) => order.id !== activeOrderId));
              setActiveOrderId(null);
              if (serviceMode === "delivery") {
                setDeliveryName("");
                setDeliveryPhone("");
                setDeliveryAddress("");
                setServiceNotes("");
                setServiceStatus("delivery_new");
                void refreshDeliveryHistory();
              } else {
                setServiceNotes("");
                setServiceStatus("occupied");
                setSelectedTableId(null);
              }
            }

            const promo = (res as { promotion?: CheckoutPromotion | null }).promotion;
            const chargedTotal = Number((res as { total?: number }).total);
            const surcharge = (res as {
              surcharge?: { method: "card"; percent: number; amount: number } | null;
            }).surcharge;
            const fiscal = (res as { fiscal?: {
              voucherType: number;
              voucherTypeLabel: string;
              posNumber: number;
              voucherNumber: number;
              cae: string;
              caeExpiresAt: string;
              qrPayload: string;
              fiscalTaxDetails?: FiscalTaxDetails;
            } | null }).fiscal;
            const documentOutputMode =
              (res as { documentOutputMode?: "ticket" | "factura" }).documentOutputMode === "factura"
                ? "factura"
                : "ticket";

            if (p.print_ticket) {
              const customerName =
                p.customer_id != null
                  ? posCustomers.find((customer) => customer.id === p.customer_id)?.name ?? null
                  : null;
              const ticketData = {
                kind: "sale" as const,
                business,
                items: cart.items,
                total: Number.isFinite(chargedTotal) ? chargedTotal : promo?.total_after ?? cart.total,
                saleId: res.saleId,
                paymentMethod: p.payment_method,
                paymentSplit: p.payment_details?.split
                  ? p.payment_details.split.map((part) => ({
                      method: part.method,
                      amount: Number(part.amount) || 0,
                    }))
                  : undefined,
                customerName,
                paymentMethodLabels: paymentLabelMap,
                cashReceived: p.cash_received,
                promotion: promo ?? null,
                surcharge: surcharge ?? null,
                fiscal: fiscal
                  ? {
                      voucherTypeLabel: fiscal.voucherTypeLabel,
                      posNumber: fiscal.posNumber,
                      voucherNumber: fiscal.voucherNumber,
                      cae: fiscal.cae,
                      caeExpiresAt: fiscal.caeExpiresAt,
                      qrPayload: fiscal.qrPayload,
                      fiscalTaxDetails: fiscal.fiscalTaxDetails,
                    }
                  : undefined,
              };
              if (useRawBt) {
                printTicketRawBt(formatSaleTicketPlainText(ticketData));
              } else {
                if (fiscal && documentOutputMode === "factura") {
                  printFiscalVoucherTicket(
                    {
                      id: `preview-${res.saleId}`,
                      business_id: "",
                      environment: "prod",
                      sale_id: res.saleId,
                      voucher_type: fiscal.voucherType,
                      pos_number: fiscal.posNumber,
                      voucher_number: fiscal.voucherNumber,
                      issue_date: new Date().toISOString().slice(0, 10),
                      buyer_name: p.fiscal_customer?.name ?? customerName ?? "Consumidor Final",
                      buyer_doc_type: p.fiscal_customer?.documentType === "cuit" ? 80 : p.fiscal_customer ? 96 : 99,
                      buyer_doc_number: p.fiscal_customer?.documentNumber ?? "0",
                      total: Number.isFinite(chargedTotal) ? chargedTotal : promo?.total_after ?? cart.total,
                      cae: fiscal.cae,
                      cae_expires_at: fiscal.caeExpiresAt,
                      status: "approved",
                      billing_mode: "per_sale",
                      qr_payload: fiscal.qrPayload,
                      fiscalTaxDetails: fiscal.fiscalTaxDetails,
                      rejection_reason: null,
                      created_at: new Date().toISOString(),
                      fiscal_voucher_items: cart.items.map((item) => ({
                        id: `${res.saleId}-${item.product_id ?? item.name}`,
                        name: item.name,
                        quantity: Number(item.quantity),
                        unit_price: Number(item.unit_price),
                        subtotal: Math.round(Number(item.quantity) * Number(item.unit_price) * 100) / 100,
                      })),
                    },
                    business
                  );
                  if (printWin && !printWin.closed) printWin.close();
                } else {
                  const ok = printTicketInBrowser(ticketData, { preOpenedWindow: printWin });
                  if (!ok && printWin && !printWin.closed) printWin.close();
                }
              }
            } else if (printWin && !printWin.closed) {
              printWin.close();
            }

            consumeLocalStockAfterSale(cart.items);
            cart.clear();
            setIssueFiscal(Boolean(fiscalConfig?.isActive));
            closePayment();
            focusScannerAfterSale();
            setSaleSuccess({
              total: Number.isFinite(chargedTotal) ? chargedTotal : promo?.total_after ?? cart.total,
              paymentLabel: paymentLabelMap[p.payment_method] ?? (p.payment_method === "mixed" ? "Pago mixto" : p.payment_method),
              saleId: res.saleId,
            });
            const fiscalHint = fiscal
              ? ` · ${fiscal.voucherTypeLabel} ${fiscal.cae.slice(0, 8)}…`
              : "";
            toast.success("Venta registrada", {
              description: promo
                ? `ID ${res.saleId.slice(0, 8)} · Promo: ${promo.name} (-$${promo.amount.toFixed(2)})${fiscalHint}`
                : `ID ${res.saleId.slice(0, 8)}${fiscalHint}`,
            });
            if (res.fiscalError) {
              toast.error("La venta quedó registrada sin CAE", { description: res.fiscalError });
            }

            const celebrate = await shouldCelebrateOnboardingAfterSale();
            if (celebrate) {
              router.push("/app/onboarding?celebrate=1");
              return;
            }
            router.refresh();
          } catch (err) {
            if (printWin && !printWin.closed) printWin.close();
            toast.error("No se pudo cobrar", {
              description: err instanceof Error ? err.message : "Error",
            });
          }
        })();
      });
    },
    [
      activeOrderId,
      applyStockConflictsToCart,
      business,
      cart,
      closePayment,
      consumeLocalStockAfterSale,
      focusScannerAfterSale,
      paymentLabelMap,
      router,
      serviceMode,
      startTransition,
      refreshDeliveryHistory,
    ]
  );

  const onMercadoPagoAutoPaid = React.useCallback(
    ({
      saleId,
      printTicket: shouldPrint,
      fiscal,
    }: {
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
    }) => {
      if (cart.items.length === 0) return;
      const paidTotal = fiscal?.total ?? cart.total;
      const ticketPayload = shouldPrint
        ? {
            kind: "sale" as const,
            business,
            items: cart.items,
            total: paidTotal,
            saleId,
            paymentMethod: "mercadopago",
            paymentSplit: undefined,
            paymentMethodLabels: paymentLabelMap,
            cashReceived: undefined,
            fiscal: fiscal
              ? {
                  voucherTypeLabel: voucherTypeLabel(fiscal.voucherType),
                  posNumber: fiscal.posNumber,
                  voucherNumber: fiscal.voucherNumber,
                  cae: fiscal.cae,
                  caeExpiresAt: fiscal.caeExpiresAt,
                  qrPayload: fiscal.qrPayload,
                  fiscalTaxDetails: fiscal.fiscalTaxDetails,
                }
              : undefined,
          }
        : null;
      consumeLocalStockAfterSale(cart.items);
      cart.clear();
      setIssueFiscal(Boolean(fiscalConfig?.isActive));
      closePayment();
      focusScannerAfterSale();
      setSaleSuccess({
        total: paidTotal,
        paymentLabel: paymentLabelMap.mercadopago ?? "Mercado Pago",
        saleId,
      });
      if (activeOrderId && (serviceMode === "delivery" || serviceMode === "tables")) {
        void closeServiceOrder({ id: activeOrderId });
        setServiceOrdersState((prev) => prev.filter((order) => order.id !== activeOrderId));
        setActiveOrderId(null);
        if (serviceMode === "delivery") {
          setDeliveryName("");
          setDeliveryPhone("");
          setDeliveryAddress("");
          setServiceNotes("");
          setServiceStatus("delivery_new");
          void refreshDeliveryHistory();
        } else {
          setServiceNotes("");
          setServiceStatus("occupied");
          setSelectedTableId(null);
        }
      }
      toast.success("Pago acreditado — venta registrada", {
        description: `ID ${saleId.slice(0, 8)}`,
        ...(ticketPayload && {
          action: {
            label: "Imprimir ticket",
            onClick: () => {
              if (isAndroidUserAgent()) {
                printTicketRawBt(formatSaleTicketPlainText(ticketPayload));
              } else {
                if (fiscal && fiscalConfig?.documentOutputMode === "factura") {
                  printFiscalVoucherTicket(
                    {
                      id: `preview-${saleId}`,
                      business_id: "",
                      environment: "prod",
                      sale_id: saleId,
                      voucher_type: fiscal.voucherType,
                      pos_number: fiscal.posNumber,
                      voucher_number: fiscal.voucherNumber,
                      issue_date: new Date().toISOString().slice(0, 10),
                      buyer_name: "Consumidor Final",
                      buyer_doc_number: "0",
                      total: paidTotal,
                      cae: fiscal.cae,
                      cae_expires_at: fiscal.caeExpiresAt,
                      status: "approved",
                      billing_mode: "per_sale",
                      qr_payload: fiscal.qrPayload,
                      fiscalTaxDetails: fiscal.fiscalTaxDetails,
                      rejection_reason: null,
                      created_at: new Date().toISOString(),
                      fiscal_voucher_items: cart.items.map((item) => ({
                        id: `${saleId}-${item.product_id ?? item.name}`,
                        name: item.name,
                        quantity: Number(item.quantity),
                        unit_price: Number(item.unit_price),
                        subtotal: Math.round(Number(item.quantity) * Number(item.unit_price) * 100) / 100,
                      })),
                    },
                    business
                  );
                } else {
                  printTicketInBrowser(ticketPayload);
                }
              }
            },
          },
        }),
      });
      void (async () => {
        const celebrate = await shouldCelebrateOnboardingAfterSale();
        if (celebrate) {
          router.push("/app/onboarding?celebrate=1");
          return;
        }
        router.refresh();
      })();
    },
    [activeOrderId, business, cart, closePayment, consumeLocalStockAfterSale, fiscalConfig?.documentOutputMode, fiscalConfig?.isActive, focusScannerAfterSale, paymentLabelMap, refreshDeliveryHistory, router, serviceMode]
  );

  const posGuideActive = Boolean(guidePosStep && cashOpen && !paymentOpen);
  const posSpotlightRef = cart.items.length > 0 ? cobrarGuideRef : searchGuideRef;

  /** True when the salon floor-plan should be the base layout (tables mode). */
  const showSalonView = businessType === "gastronomy" && serviceMode === "tables";
  /** True when the delivery kanban should be the base layout (delivery mode). */
  const showDeliveryView = businessType === "gastronomy" && serviceMode === "delivery";
  /** True when the table order modal should be shown over the salon. */
  const tableModalOpen = showSalonView && !!selectedTableId;

  React.useEffect(() => {
    if (!posGuideActive || cart.items.length > 0) return;
    const id = window.requestAnimationFrame(() => {
      searchGuideRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
      searchRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(id);
  }, [posGuideActive, cart.items.length]);

  React.useEffect(() => {
    if (serviceMode !== "delivery") {
      setDeliveryViewMode("kanban");
    }
  }, [serviceMode]);

  React.useEffect(() => {
    if (!showDeliveryView) return;
    if (deliveryViewMode !== "history") return;
    void refreshDeliveryHistory();
  }, [showDeliveryView, deliveryViewMode, refreshDeliveryHistory]);

  return (
    <div className="relative">
      <OnboardingSpotlight
        active={posGuideActive}
        targetRef={posSpotlightRef}
        stackBase={55}
        dimBackground={false}
        stepIndex={4}
        totalSteps={ONBOARDING_GUIDE_TOTAL_STEPS}
        title={cart.items.length > 0 ? "Cobrar la venta" : "Escaneá o buscá un producto"}
        description={
          cart.items.length > 0
            ? "Elegí el medio de pago en las tarjetas y tocá «Cobrar» para revisar y confirmar la venta."
            : "Usá el buscador/escáner para agregar un producto al carrito. Después te guiamos al botón Cobrar."
        }
      />

      {!cashOpen && (
        <div className="mb-4 rounded-lg border border-amber-500/50 bg-amber-500/10 px-4 py-3 text-sm text-amber-700 dark:text-amber-300">
          <span className="font-semibold">Caja cerrada:</span> Abrí un turno en la sección{" "}
          <a href="/app/cash" className="underline hover:text-amber-600">Caja</a> para poder vender.
        </div>
      )}
      {showSalonView && (
        <div className="min-h-[calc(100dvh-7rem)] bg-[var(--pos-bg)]">
          <div className="mx-auto w-full max-w-7xl px-3 pt-2 pb-8 sm:px-4 sm:pt-4">
            {/* Mode tabs */}
            <div className="mb-4 flex flex-wrap gap-2 rounded-2xl border border-[var(--pos-border)] bg-[var(--pos-surface)] p-3 shadow-sm">
              {gastronomyModes.map((mode) => {
                const Icon = mode.icon;
                const active = serviceMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setServiceMode(mode.id)}
                    className={cn(
                      "inline-flex items-center gap-2 rounded-2xl border px-3 py-2 text-sm font-semibold transition",
                      active
                        ? "border-foreground bg-foreground text-background"
                        : "border-[var(--pos-border)] bg-[var(--pos-surface-2)] text-muted-foreground hover:border-[var(--pos-border)]"
                    )}
                  >
                    <Icon className="size-4" />
                    {mode.label}
                  </button>
                );
              })}
              <div className="ml-auto flex items-center gap-1.5 text-xs text-muted-foreground">
                <UtensilsCrossed className="size-3.5" />
                <span className="font-semibold">Salón</span>
              </div>
            </div>
            {/* Salon floor-plan grid */}
            <SalonView
              tables={gastronomyTables}
              tableOrdersByTableId={tableOrdersByTableId}
              onSelectTable={onSelectTable}
              onAdvanceStatus={onAdvanceKanbanStatus}
              onPayTable={onPayTable}
              onEditTableOrder={onEditTableOrder}
            />
          </div>

          {/* Table order modal — overlays the salon without replacing it */}
          {tableModalOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-1 sm:p-2">
              <div className="relative flex w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-[var(--pos-surface)] shadow-2xl h-[92dvh]">
                <button
                  type="button"
                  onClick={() => setSelectedTableId(null)}
                  className="absolute right-3 top-3 z-10 flex size-8 items-center justify-center rounded-full bg-[var(--pos-surface-2)] text-muted-foreground transition hover:bg-muted hover:text-foreground"
                  aria-label="Cerrar"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                </button>
                <TableOrderView
                  tableName={selectedTableName ?? "Mesa"}
                  items={cart.items}
                  categories={categories}
                  products={visible}
                  allProducts={products}
                  selectedCategory={selectedCategory}
                  onSelectCategory={setSelectedCategory}
                  serviceStatus={serviceStatus}
                  serviceNotes={serviceNotes}
                  onAddProduct={(p) => addProduct(p, { silentToast: true })}
                  onRemoveProduct={cart.remove}
                  onSetQty={cart.setQty}
                  onSave={async () => {
                    const ok = await persistCurrentServiceOrder();
                    if (ok) setSelectedTableId(null);
                  }}
                  onBack={() => setSelectedTableId(null)}
                  onOpenNotes={() => setNotesModalOpen(true)}
                  onOpenPayment={openPayment}
                  pending={pending}
                  hasMore={hasMore}
                  onLoadMore={loadMore}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {showDeliveryView && (
        <div className="min-h-[calc(100dvh-7rem)] bg-[var(--pos-bg)]">
          <div className="mx-auto w-full max-w-7xl px-3 pt-2 pb-8 sm:px-4 sm:pt-4">
            {/* Mode tabs */}
            <div className="mb-4 flex flex-wrap gap-2 rounded-2xl border border-[var(--pos-border)] bg-[var(--pos-surface)] p-3 shadow-sm">
              {gastronomyModes.map((mode) => {
                const Icon = mode.icon;
                const active = serviceMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setServiceMode(mode.id)}
                    className={cn(
                      "inline-flex items-center gap-2 rounded-2xl border px-3 py-2 text-sm font-semibold transition",
                      active
                        ? "border-foreground bg-foreground text-background"
                        : "border-[var(--pos-border)] bg-[var(--pos-surface-2)] text-muted-foreground hover:border-[var(--pos-border)]"
                    )}
                  >
                    <Icon className="size-4" />
                    {mode.label}
                  </button>
                );
              })}
              <div className="ml-auto flex items-center gap-1.5 text-xs text-muted-foreground">
                <Bike className="size-3.5" />
                <span className="font-semibold">Delivery</span>
              </div>
            </div>

            {/* Kanban / Historial toggle */}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center overflow-hidden rounded-xl border border-[var(--pos-border)] bg-[var(--pos-surface-2)] p-0.5">
                <button
                  type="button"
                  onClick={() => setDeliveryViewMode("kanban")}
                  className={cn(
                    "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                    deliveryViewMode === "kanban"
                      ? "bg-[var(--pos-surface)] text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <Columns3 className="size-3.5" />
                  Kanban
                </button>
                <button
                  type="button"
                  onClick={() => setDeliveryViewMode("history")}
                  className={cn(
                    "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                    deliveryViewMode === "history"
                      ? "bg-[var(--pos-surface)] text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <History className="size-3.5" />
                  Historial del día
                </button>
              </div>
            </div>

            {deliveryViewMode === "kanban" ? (
            <DeliveryKanban
              business={business}
              orders={deliveryOrders}
              onNewOrder={openNewDeliveryOrder}
              onEditOrder={openEditDeliveryOrder}
              onAdvanceStatus={onAdvanceDeliveryStatus}
              onPayOrder={onPayDeliveryOrder}
            />
            ) : (
            <DeliveryHistoryTable
              orders={deliveryHistory}
              loading={deliveryHistoryLoading}
              onRefresh={() => void refreshDeliveryHistory()}
            />
            )}
          </div>

          {/* Delivery order modal — overlays the kanban */}
          {deliveryModalOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-1 sm:p-2">
              <div className="relative flex w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-[var(--pos-surface)] shadow-2xl h-[92dvh]">
                <button
                  type="button"
                  onClick={closeDeliveryModal}
                  className="absolute right-3 top-3 z-10 flex size-8 items-center justify-center rounded-full bg-[var(--pos-surface-2)] text-muted-foreground transition hover:bg-muted hover:text-foreground"
                  aria-label="Cerrar"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                </button>
                <DeliveryOrderModal
                  key={activeOrderId ?? "new"}
                  orderId={activeOrderId}
                  initialName={deliveryName}
                  initialPhone={deliveryPhone}
                  initialAddress={deliveryAddress}
                  initialNotes={serviceNotes}
                  items={cart.items}
                  categories={categories}
                  products={visible}
                  allProducts={products}
                  selectedCategory={selectedCategory}
                  onSelectCategory={setSelectedCategory}
                  onAddProduct={(p) => addProduct(p, { silentToast: true })}
                  onRemoveProduct={cart.remove}
                  onSetQty={cart.setQty}
                  onSave={onDeliveryModalSave}
                  hasMore={hasMore}
                  onLoadMore={loadMore}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {!showSalonView && !showDeliveryView && (
      <POSLayout
        header={
          <div className="flex w-full flex-col gap-2">
            {/* Compact table order bar — only when a table is selected */}
            {serviceMode === "tables" && selectedTableId && (
              <div className="flex flex-wrap items-center gap-1.5">
                {/* ← Salón */}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1.5 rounded-xl border-slate-300 text-xs font-semibold"
                  onClick={() => setSelectedTableId(null)}
                >
                  <ArrowLeft className="size-3.5" />
                  Salón
                </Button>

                {/* Separator */}
                <span className="mx-0.5 hidden h-5 w-px bg-[var(--pos-border)] sm:block" />

                {/* Table name */}
                <span className="text-sm font-extrabold tracking-tight text-foreground">
                  {selectedTableName}
                </span>

                {cart.items.length === 0 ? (
                  /* Empty cart — just show a hint, no actions needed */
                  <span className="text-xs text-muted-foreground">Agregá productos al pedido</span>
                ) : (
                  <>
                    {/* Separator */}
                    <span className="mx-0.5 hidden h-5 w-px bg-[var(--pos-border)] sm:block" />

                    {/* Status pills */}
                    <div className="flex gap-1">
                      {[
                        { id: "occupied", label: "Ocupada" },
                        { id: "preparing", label: "En prep." },
                        { id: "served", label: "Servida" },
                      ].map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setServiceStatus(s.id)}
                          className={cn(
                            "rounded-full border px-2.5 py-1 text-xs font-semibold transition",
                            serviceStatus === s.id
                              ? "border-foreground bg-foreground text-background"
                              : "border-[var(--pos-border)] bg-[var(--pos-surface)] text-muted-foreground hover:border-[var(--pos-border)]"
                          )}
                        >
                          {s.label}
                        </button>
                      ))}
                    </div>

                    {/* Notes button */}
                    <button
                      type="button"
                      onClick={() => setNotesModalOpen(true)}
                      className={cn(
                        "flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition",
                        serviceNotes.trim()
                          ? "border-amber-400 bg-amber-50 text-amber-700 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/30 dark:text-amber-300 dark:hover:bg-amber-900/40"
                          : "border-[var(--pos-border)] bg-[var(--pos-surface)] text-muted-foreground hover:border-[var(--pos-border)]"
                      )}
                    >
                      <NotebookPen className="size-3.5" />
                      <span className="hidden sm:inline">{serviceNotes.trim() ? "Ver nota" : "Notas"}</span>
                    </button>

                    {/* Guardar */}
                    <button
                      type="button"
                      onClick={() => void persistCurrentServiceOrder()}
                      className="ml-auto flex items-center gap-1.5 rounded-full border border-emerald-600 bg-emerald-600 px-3 py-1 text-xs font-semibold text-white transition hover:bg-emerald-700 active:bg-emerald-800"
                    >
                      <Save className="size-3.5" />
                      Guardar
                    </button>
                  </>
                )}
              </div>
            )}

            {/* Search + quick sale + scan row */}
            <div
              className={cn(
                "grid w-full grid-cols-2 gap-2 lg:items-stretch lg:gap-3",
                quickSaleCategories.length > 0
                  ? "lg:grid-cols-[minmax(18rem,1fr)_minmax(22rem,auto)_auto]"
                  : "lg:grid-cols-[minmax(18rem,1fr)_auto]"
              )}
            >
              <div
                ref={searchGuideRef}
                className={cn(
                  "order-1 col-span-2 min-w-0 lg:col-span-1",
                  posGuideActive &&
                    cart.items.length === 0 &&
                    "relative z-[82] rounded-2xl shadow-[0_0_0_4px_rgba(16,185,129,0.55),0_8px_40px_-8px_rgba(16,185,129,0.35)]"
                )}
              >
                <SearchBar
                  inputRef={searchRef}
                  value={query}
                  onChange={setQuery}
                  onKeyDown={onSearchKeyDown}
                  placeholder={catalogMode ? "Buscar por nombre o categoría..." : "Buscar producto por nombre o código..."}
                />
                {isMobilePos && query.trim() ? (
                  <div className="mt-2 overflow-hidden rounded-xl border border-cyan-300/35 bg-[#07172f]/95 shadow-[0_18px_45px_-20px_rgba(2,12,50,.95)] backdrop-blur-xl lg:hidden">
                    <div className="flex items-center justify-between border-b border-white/10 px-3 py-2 text-[11px] font-semibold text-blue-100/80">
                      <span>{filteredCount === 1 ? "1 producto encontrado" : `${filteredCount} productos encontrados`}</span>
                      <span>Tocá para agregar</span>
                    </div>
                    {visible.length > 0 ? (
                      <div className="max-h-[min(32dvh,16rem)] divide-y divide-white/10 overflow-y-auto overscroll-contain">
                        {visible.slice(0, 8).map((product) => {
                          const availableStock = product.sold_by_weight ? product.stock_decimal : product.stock;
                          const stockLabel = product.sold_by_weight ? `${availableStock} kg` : `${availableStock} u.`;
                          return (
                            <button
                              key={`mobile-search-${product.id}`}
                              type="button"
                              onClick={() => {
                                searchRef.current?.blur();
                                addProduct(product);
                              }}
                              className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left transition active:bg-cyan-300/15"
                            >
                              <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-white/10">
                                {product.image_url ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img src={product.image_url} alt="" className="size-full object-cover" />
                                ) : (
                                  <Tags className="size-4 text-cyan-300" />
                                )}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-bold text-white">{product.name}</span>
                                <span className="block truncate text-[11px] text-blue-100/65">
                                  {[product.category, stockLabel].filter(Boolean).join(" · ")}
                                </span>
                              </span>
                              <span className="shrink-0 text-right">
                                <span className="block text-sm font-extrabold text-emerald-300">
                                  {new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 2 }).format(product.price)}
                                </span>
                                <span className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-bold text-cyan-200">
                                  <Plus className="size-3" /> Agregar
                                </span>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="px-4 py-5 text-center text-sm text-blue-100/70">
                        No encontramos productos con “{query.trim()}”.
                      </div>
                    )}
                  </div>
                ) : null}
              </div>

              {quickSaleCategories.length > 0 ? (
                <div className="order-2 col-span-2 grid h-10 min-w-0 grid-cols-[minmax(0,1fr)_8rem_2.75rem] overflow-hidden rounded-xl border border-cyan-300/50 bg-blue-950/45 shadow-[0_8px_24px_-16px_rgba(34,211,238,.8)] lg:col-span-1 lg:h-12 lg:grid-cols-[minmax(9rem,1fr)_8rem_3rem]">
                  <label className="relative min-w-0 border-r border-cyan-200/20">
                    <Tags className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-cyan-300" />
                    <span className="sr-only">Rubro</span>
                    <select
                      aria-label="Rubro para venta manual"
                      className="h-full w-full cursor-pointer appearance-none truncate bg-transparent pl-9 pr-8 text-xs font-semibold text-blue-50 outline-none focus:bg-cyan-300/10 lg:text-sm"
                      value={quickSaleCategoryId}
                      onChange={(e) => setQuickSaleCategoryId(e.target.value)}
                    >
                      {quickSaleCategories.map((row) => (
                        <option key={row.id} value={row.id} className="bg-slate-950 text-white">
                          {row.name}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-cyan-300 drop-shadow-[0_0_5px_rgba(34,211,238,.75)]" strokeWidth={2.5} />
                  </label>

                  <label className="relative min-w-0 border-r border-cyan-200/20">
                    <DollarSign className="pointer-events-none absolute left-2 top-1/2 size-4 -translate-y-1/2 text-emerald-300" />
                    <span className="sr-only">Importe manual</span>
                    <Input
                      ref={quickSaleAmountRef}
                      inputMode="decimal"
                      aria-label="Importe manual"
                      placeholder="Importe"
                      className="h-full rounded-none border-0 bg-transparent pl-7 pr-2 text-xs font-bold text-white shadow-none placeholder:text-blue-200/65 focus-visible:ring-0 lg:text-sm"
                      value={quickSaleAmount}
                      onChange={(e) => setQuickSaleAmount(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          addQuickSaleToCart();
                        }
                      }}
                    />
                  </label>

                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Agregar importe manual a la venta"
                    title="Agregar importe manual"
                    className="h-full w-full rounded-none bg-cyan-400/10 text-cyan-200 hover:bg-cyan-300/25 hover:text-white"
                    onClick={addQuickSaleToCart}
                  >
                    <Plus className="size-5" />
                  </Button>
                </div>
              ) : null}

              <Button
                type="button"
                variant="outline"
                className="order-3 col-span-2 h-10 w-full shrink-0 gap-1.5 rounded-xl border-cyan-300/50 bg-blue-950/35 px-2 text-xs font-semibold text-cyan-100 shadow-[0_8px_24px_-16px_rgba(34,211,238,.8)] hover:bg-cyan-300/15 hover:text-white lg:col-span-1 lg:h-12 lg:w-auto lg:min-w-[9rem] lg:text-base"
                onClick={() => setScannerOpen(true)}
              >
                <ScanLine className="size-5" />
                {catalogMode ? "Escanear opcional" : "Escanear"}
              </Button>
            </div>
          </div>
        }
        left={
          <div className="flex h-full min-h-0 flex-col">
            {/* Gastronomy mode panel — hidden when a table is selected (compact bar in header handles it) */}
            {businessType === "gastronomy" && gastronomyModes.length > 0 && !(serviceMode === "tables" && selectedTableId) ? (
              <div className="mb-4 space-y-3 rounded-2xl border border-[var(--pos-border)] bg-[var(--pos-surface)] p-3">
                <div className="flex flex-wrap gap-2">
                  {gastronomyModes.map((mode) => {
                    const Icon = mode.icon;
                    const active = serviceMode === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => setServiceMode(mode.id)}
                        className={cn(
                          "inline-flex items-center gap-2 rounded-2xl border px-3 py-2 text-sm font-semibold transition",
                          active
                            ? "border-foreground bg-foreground text-background"
                            : "border-[var(--pos-border)] bg-[var(--pos-surface-2)] text-muted-foreground hover:border-[var(--pos-border)]"
                        )}
                      >
                        <Icon className="size-4" />
                        {mode.label}
                      </button>
                    );
                  })}
                </div>
                {serviceMode === "tables" ? null : (
                  <div className="rounded-xl border border-dashed border-emerald-300 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300">
                    Mostrador activo: cobro directo y rápido como caja de atención.
                  </div>
                )}
              </div>
            ) : null}
            {catalogMode ? (
              <div className="mb-4 space-y-3">
                <div className="flex flex-wrap gap-2">
                  {categories.map((category) => {
                    const active = selectedCategory === category;
                    return (
                      <button
                        key={category}
                        type="button"
                        onClick={() => setSelectedCategory(category)}
                        className={cn(
                          "rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                          active
                            ? "border-[var(--pos-accent)] bg-[var(--pos-accent)] text-white"
                            : "border-[var(--pos-border)] bg-[var(--pos-surface-2)] text-muted-foreground hover:border-[var(--pos-accent)]/50"
                        )}
                      >
                        {category === "all" ? "Todas" : category}
                      </button>
                    );
                  })}
                </div>
                {businessType === "fashion" && sizes.length > 1 ? (
                  <div className="flex flex-wrap gap-2">
                    {sizes.map((size) => {
                      const active = selectedSize === size;
                      return (
                        <button
                          key={size}
                          type="button"
                          onClick={() => setSelectedSize(size)}
                          className={cn(
                            "rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                            active
                              ? "border-foreground bg-foreground text-background"
                              : "border-[var(--pos-border)] bg-[var(--pos-surface-2)] text-muted-foreground hover:border-[var(--pos-border)]"
                          )}
                        >
                          {size === "all" ? "Todos los talles" : `Talle ${size}`}
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            ) : null}
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="text-sm font-semibold">{catalogMode ? "Catálogo" : "Productos"}</div>
              <div className="flex items-center gap-2">
                <div className="inline-flex rounded-lg border border-[var(--pos-border)] bg-[var(--pos-surface-2)] p-0.5" aria-label="Vista de productos">
                  <button type="button" onClick={() => changeProductViewMode("grid")} aria-pressed={productViewMode === "grid"} className={cn("flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-semibold transition", productViewMode === "grid" ? "bg-blue-600 text-white shadow-sm" : "text-muted-foreground hover:text-foreground")}><Grid2X2 className="size-3.5" /> Cuadrícula</button>
                  <button type="button" onClick={() => changeProductViewMode("list")} aria-pressed={productViewMode === "list"} className={cn("flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-semibold transition", productViewMode === "list" ? "bg-blue-600 text-white shadow-sm" : "text-muted-foreground hover:text-foreground")}><List className="size-3.5" /> Tabla</button>
                </div>
                <div className="hidden text-xs text-muted-foreground sm:block">
                  Mostrando {Math.min((productPage - 1) * productPageSize + 1, filteredCount)}–{Math.min(productPage * productPageSize, filteredCount)} de {filteredCount}
                </div>
              </div>
            </div>
            <ProductGrid
              products={paginated}
              onAdd={addProduct}
              onLoadMore={loadMore}
              hasMore={false}
              page={productPage}
              totalPages={productTotalPages}
              totalCount={filteredCount}
              onPageChange={setProductPage}
              mode={catalogMode ? "catalog" : "table"}
              viewMode={productViewMode}
              lastAddedProductId={cart.lastAddedProductId}
              onConsumeLastAdded={cart.consumeLastAdded}
            />
          </div>
        }
        right={
          <div className={cn("relative min-h-0 h-full", posGuideActive && "z-[82]")}>
            <CartPanel
              guidePanelRef={cartPanelGuideRef}
              guideCobrarRef={cobrarGuideRef}
              items={cart.items}
              total={cart.total}
              contextLabel={cartContextLabel}
              pending={pending}
              onInc={increaseCartItem}
              onDec={cart.dec}
              onSetQty={requestCartQuantity}
              onRemove={cart.remove}
              onOpenPayment={openPayment}
              onHoldSale={() => void putCurrentSaleOnHold()}
              onOpenHeldSales={openHeldSales}
              heldSalesCount={heldSales.length}
              paymentMethods={activePaymentMethods}
              selectedPaymentMethod={selectedPaymentMethod}
              onSelectPaymentMethod={setSelectedPaymentMethod}
              fiscalAvailable={Boolean(fiscalConfig?.isActive)}
              issueFiscal={issueFiscal}
              onIssueFiscalChange={setIssueFiscal}
              onFocusScanner={() => searchRef.current?.focus()}
              lastAddedProductId={cart.lastAddedProductId}
            />
          </div>
        }
      />
      )}

      <BarcodeScanner
        open={scannerOpen}
        continuous={isMobilePos}
        steppedAfterSuccess={isMobilePos}
        getCartQuantityForProduct={getCartQuantityForProduct}
        onAdjustCartQuantity={onAdjustCartQuantityFromScanner}
        onClose={() => setScannerOpen(false)}
        onDecoded={(code) => procesarCodigo(code, { silentToast: isMobilePos })}
      />

      {stockRequest ? <StockProtectionModal
        key={`${stockRequest.product.id}:${stockRequest.requestedQuantity}`}
        product={stockRequest.product}
        requestedQuantity={stockRequest.requestedQuantity}
        canEditStock={canEditStock}
        pending={stockUpdating}
        onClose={() => setStockRequest(null)}
        onSave={(stock) => void saveQuickStock(stock)}
      /> : null}

      <PaymentModal
        open={paymentOpen}
        total={cart.total}
        items={cart.items}
        business={business}
        pending={pending}
        defaultMethod={showSalonView || selectedPaymentMethod === "mixed" ? defaultPaymentMethod : selectedPaymentMethod}
        preselectedMethod={showSalonView ? undefined : selectedPaymentMethod}
        paymentMethodConfig={paymentMethodConfig}
        customers={posCustomers}
        mercadoPagoQrReady={mercadoPagoQrReady}
        fiscalConfig={fiscalConfig}
        issueFiscal={issueFiscal}
        onClose={closePayment}
        onConfirm={onConfirmPayment}
        onMercadoPagoAutoPaid={onMercadoPagoAutoPaid}
      />

      <HeldSalesModal
        open={heldSalesOpen}
        rows={heldSales}
        loading={heldSalesLoading}
        onClose={() => setHeldSalesOpen(false)}
        onResume={(row) => void resumeHeldSale(row)}
        onDelete={(row) => void removeHeldSale(row)}
      />

      {saleSuccess ? (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-sm rounded-3xl border border-emerald-500/25 bg-card p-6 text-center shadow-2xl">
            <div className="mx-auto flex size-16 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="size-9" strokeWidth={2.2} />
            </div>
            <h2 className="mt-4 text-2xl font-bold tracking-tight">Venta exitosa</h2>
            <p className="mt-1 text-sm text-muted-foreground">El cobro se registró correctamente.</p>
            <div className="mt-5 rounded-2xl border bg-muted/30 px-4 py-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Total cobrado</div>
              <div className="mt-1 text-3xl font-bold text-emerald-600 dark:text-emerald-400">
                ${saleSuccess.total.toFixed(2)}
              </div>
              <div className="mt-2 text-sm font-medium">{saleSuccess.paymentLabel}</div>
              <div className="mt-1 font-mono text-[10px] text-muted-foreground">Venta #{saleSuccess.saleId.slice(0, 8)}</div>
            </div>
            <Button
              type="button"
              className="mt-5 h-12 w-full rounded-xl bg-emerald-600 text-base font-bold text-white hover:bg-emerald-700"
              onClick={() => {
                setSaleSuccess(null);
                window.setTimeout(() => searchRef.current?.focus(), 0);
              }}
            >
              Nueva venta
            </Button>
          </div>
        </div>
      ) : null}

      {/* Notes modal for table orders */}
      {notesModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/40"
            onClick={() => setNotesModalOpen(false)}
          />
          <div className="relative z-10 w-full max-w-sm rounded-2xl bg-[var(--pos-surface)] p-5 shadow-2xl">
            <h3 className="mb-1 text-sm font-bold text-foreground">Notas del pedido</h3>
            <p className="mb-3 text-xs text-muted-foreground">
              Extras, alergias, preferencias, postre, café…
            </p>
            <textarea
              value={serviceNotes}
              onChange={(e) => setServiceNotes(e.target.value)}
              placeholder="Ej: sin cebolla, sin TACC, traer pan extra…"
              rows={4}
              autoFocus
              className="flex w-full rounded-lg border border-input bg-[var(--pos-surface-2)] px-3 py-2 text-sm shadow-xs placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            />
            <div className="mt-3 flex justify-end">
              <Button
                type="button"
                size="sm"
                onClick={() => setNotesModalOpen(false)}
              >
                Listo
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
