"use server";

import { cookies } from "next/headers";

import { defaultProductVatCode, productVatPilotEnabled, productVatOptions } from "@/app/app/(main)/products/product-vat";
import { revalidatePath } from "next/cache";

import { createMonitoredAction } from "@/lib/action-wrapper";
import { normalizeScaleCode } from "@/lib/scale-barcode";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

type MembershipRow = {
  role: string | null;
  permissions: Record<string, unknown> | null;
};

function getActiveBusinessId(cookieStore: Awaited<ReturnType<typeof cookies>>) {
  return cookieStore.get("active_business_id")?.value ?? null;
}

function toNumber(input: FormDataEntryValue | null) {
  const raw = String(input ?? "").replace(",", ".").trim();
  if (!raw) return 0;
  const n = Number(raw);
  return Number.isFinite(n) ? n : 0;
}

function toNullableDate(input: FormDataEntryValue | null) {
  const raw = String(input ?? "").trim();
  if (!raw) return null;
  return raw;
}

function toNullableText(input: FormDataEntryValue | null) {
  const raw = String(input ?? "").trim();
  return raw || null;
}

function toNullableScaleCode(input: FormDataEntryValue | null) {
  return normalizeScaleCode(String(input ?? ""));
}

function splitVariantValues(input: FormDataEntryValue | null) {
  const raw = String(input ?? "").trim();
  if (!raw) return [];
  return Array.from(
    new Set(
      raw
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean)
    )
  );
}

function normalizeFileName(fileName: string) {
  return fileName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9.-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
}

function getImageExtension(file: File) {
  const fromType = file.type.split("/")[1]?.trim().toLowerCase();
  if (fromType) {
    if (fromType === "jpeg") return "jpg";
    return fromType;
  }
  const fromName = file.name.split(".").pop()?.trim().toLowerCase();
  return fromName || "bin";
}

function buildProductImagePath(businessId: string, productId: string, file: File) {
  const ext = getImageExtension(file);
  const baseName = normalizeFileName(file.name.replace(/\.[^.]+$/, "")) || "foto";
  return `${businessId}/${productId}/${baseName}.${ext}`;
}

async function uploadProductImage(params: {
  businessId: string;
  productId: string;
  file: File;
}) {
  const admin = createAdminClient();
  const path = buildProductImagePath(params.businessId, params.productId, params.file);
  const bytes = Buffer.from(await params.file.arrayBuffer());
  const { error: uploadError } = await admin.storage.from("product-images").upload(path, bytes, {
    contentType: params.file.type || undefined,
    upsert: true,
  });

  if (uploadError) {
    throw new Error(uploadError.message);
  }

  const { data } = admin.storage.from("product-images").getPublicUrl(path);
  return { imagePath: path, imageUrl: data.publicUrl };
}

async function deleteProductImage(path: string | null | undefined) {
  if (!path) return;
  const admin = createAdminClient();
  const { error } = await admin.storage.from("product-images").remove([path]);
  if (error) {
    console.warn("[products] delete image:", error.message);
  }
}

function parseProductVatCode(value: FormDataEntryValue | null): string | null {
  if (value === null || value === "") return null;
  if (typeof value !== "string" || !productVatOptions.some((option) => option.value === value)) {
    throw new Error("Alícuota de IVA inválida.");
  }
  return value;
}

async function createProductImpl(formData: FormData) {
  const cookieStore = await cookies();
  const businessId = getActiveBusinessId(cookieStore);
  if (!businessId) {
    throw new Error("missing_active_business_id");
  }

  const name = String(formData.get("name") ?? "").trim();
  if (!name) {
    throw new Error("missing_name");
  }

  const soldByWeight = String(formData.get("sold_by_weight") ?? "off") === "on";
  const businessType = String(formData.get("business_type") ?? "retail").trim();
  const baseCategory = toNullableText(formData.get("category"));
  const baseCost = toNumber(formData.get("cost"));
  const basePrice = toNumber(formData.get("price"));
  const vatFields = productVatPilotEnabled(businessId)
    ? { iva_code: parseProductVatCode(formData.get("iva_code")) ?? defaultProductVatCode }
    : {};
  const baseActive = String(formData.get("active") ?? "") !== "off";
  const baseStock = soldByWeight ? 0 : Math.trunc(toNumber(formData.get("stock")));
  const baseStockDecimal = soldByWeight ? toNumber(formData.get("stock_decimal")) : 0;
  const baseLowStockThreshold = soldByWeight ? 0 : Math.trunc(toNumber(formData.get("low_stock_threshold")));
  const baseLowStockThresholdDecimal = soldByWeight ? toNumber(formData.get("low_stock_threshold_decimal")) : 0;
  const imageFile = formData.get("image_file");
  const image = imageFile instanceof File && imageFile.size > 0 ? imageFile : null;
  const submittedBarcode = toNullableText(formData.get("barcode"));
  const submittedScaleCode = toNullableScaleCode(formData.get("scale_code"));
  const supabase = await createClient();

  if (submittedBarcode) {
    const { data: duplicate, error } = await supabase
      .from("products")
      .select("id")
      .eq("business_id", businessId)
      .eq("barcode", submittedBarcode)
      .limit(1)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (duplicate) throw new Error("Ese código ya está cargado. Escaneá otro producto.");
  }

  if (submittedScaleCode) {
    const { data: duplicate, error } = await supabase
      .from("products")
      .select("id")
      .eq("business_id", businessId)
      .eq("scale_code", submittedScaleCode)
      .limit(1)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (duplicate) throw new Error("Ese código de balanza ya está cargado. Escaneá otro producto.");
  }

  if (businessType === "fashion") {
    const sizes = splitVariantValues(formData.get("sizes_input"));
    const colors = splitVariantValues(formData.get("colors_input"));
    const variantGroup = toNullableText(formData.get("variant_group")) ?? crypto.randomUUID();
    const sizeValues = sizes.length ? sizes : [null];
    const colorValues = colors.length ? colors : [null];
    const rowIds = sizeValues.flatMap(() => colorValues.map(() => crypto.randomUUID()));
    let index = 0;
    const rows: Array<{
      id: string;
      business_id: string;
      name: string;
      barcode: string | null;
      scale_code: string | null;
      category: string | null;
      variant_group: string;
      size: string | null;
      color: string | null;
      image_path: string | null;
      image_url: string | null;
      cost: number;
      price: number;
      expires_at: null;
      sold_by_weight: boolean;
      stock: number;
      stock_decimal: number;
      low_stock_threshold: number;
      low_stock_threshold_decimal: number;
      active: boolean;
    }> = sizeValues.flatMap((size) =>
      colorValues.map((color) => ({
        id: rowIds[index++],
        business_id: businessId,
        name,
        barcode: null,
        scale_code: null,
        category: baseCategory,
        variant_group: variantGroup,
        size,
        color,
        image_path: null,
        image_url: null,
        cost: baseCost,
        price: basePrice,
        ...vatFields,
        expires_at: null,
        sold_by_weight: false,
        stock: baseStock,
        stock_decimal: 0,
        low_stock_threshold: baseLowStockThreshold,
        low_stock_threshold_decimal: 0,
        active: baseActive,
      }))
    );

    if (image) {
      const uploads = await Promise.all(rowIds.map((productId) => uploadProductImage({ businessId, productId, file: image })));
      rows.forEach((row, rowIndex) => {
        row.image_path = uploads[rowIndex]?.imagePath ?? null;
        row.image_url = uploads[rowIndex]?.imageUrl ?? null;
      });
    }
    const { error } = await supabase.from("products").insert(rows);

    if (error) {
      throw new Error(error.message);
    }

    revalidatePath("/app/products");
    revalidatePath("/app/onboarding");
    return;
  }

  const productId = crypto.randomUUID();
  const imageUpload = image ? await uploadProductImage({ businessId, productId, file: image }) : null;
  const { error } = await supabase.from("products").insert({
    id: productId,
    business_id: businessId,
    name,
    image_path: imageUpload?.imagePath ?? null,
    image_url: imageUpload?.imageUrl ?? null,
    barcode: submittedBarcode,
    scale_code: submittedScaleCode,
    category: baseCategory,
    variant_group: toNullableText(formData.get("variant_group")),
    size: toNullableText(formData.get("size")),
    color: toNullableText(formData.get("color")),
    cost: baseCost,
    price: basePrice,
    ...vatFields,
    expires_at: toNullableDate(formData.get("expires_at")),
    sold_by_weight: soldByWeight,
    stock: baseStock,
    stock_decimal: baseStockDecimal,
    low_stock_threshold: baseLowStockThreshold,
    low_stock_threshold_decimal: baseLowStockThresholdDecimal,
    active: baseActive,
  });

  if (error) {
    throw new Error(error.message);
  }

  revalidatePath("/app/products");
  revalidatePath("/app/onboarding");
}

export type ProductImportRow = {
  name: string;
  barcode?: string | null;
  scale_code?: string | null;
  category?: string | null;
  cost?: number;
  price?: number;
  sold_by_weight?: boolean;
  stock?: number;
  low_stock_threshold?: number;
  expires_at?: string | null;
  active?: boolean;
  size?: string | null;
  color?: string | null;
};

async function importProductsImpl(rows: ProductImportRow[]) {
  const cookieStore = await cookies();
  const businessId = getActiveBusinessId(cookieStore);
  if (!businessId) return { error: "Seleccioná un comercio antes de importar." };
  if (!Array.isArray(rows) || rows.length === 0) return { error: "No hay productos para importar." };
  if (rows.length > 5000) return { error: "Podés importar hasta 5.000 productos por archivo." };

  const normalizedRows = rows.map((row, index) => {
    const name = String(row?.name ?? "").trim();
    if (!name) throw new Error(`La fila ${index + 2} no tiene nombre.`);

    const numberValue = (value: unknown, field: string) => {
      const parsed = Number(value ?? 0);
      if (!Number.isFinite(parsed) || parsed < 0) {
        throw new Error(`La fila ${index + 2} tiene un valor inválido en ${field}.`);
      }
      return parsed;
    };
    const soldByWeight = row.sold_by_weight === true;
    const nullableText = (value: unknown) => String(value ?? "").trim() || null;

    return {
      id: crypto.randomUUID(),
      business_id: businessId,
      name,
      barcode: nullableText(row.barcode),
      scale_code: normalizeScaleCode(String(row.scale_code ?? "")),
      category: nullableText(row.category),
      variant_group: null,
      size: nullableText(row.size),
      color: nullableText(row.color),
      cost: numberValue(row.cost, "costo"),
      price: numberValue(row.price, "precio"),
      expires_at: nullableText(row.expires_at),
      sold_by_weight: soldByWeight,
      stock: soldByWeight ? 0 : Math.trunc(numberValue(row.stock, "stock")),
      stock_decimal: soldByWeight ? numberValue(row.stock, "stock") : 0,
      low_stock_threshold: soldByWeight ? 0 : Math.trunc(numberValue(row.low_stock_threshold, "stock mínimo")),
      low_stock_threshold_decimal: soldByWeight ? numberValue(row.low_stock_threshold, "stock mínimo") : 0,
      active: row.active !== false,
    };
  });

  const barcodes = normalizedRows.map((row) => row.barcode).filter((value): value is string => Boolean(value));
  const duplicateBarcode = barcodes.find((barcode, index) => barcodes.indexOf(barcode) !== index);
  if (duplicateBarcode) return { error: `El código de barras ${duplicateBarcode} está repetido en el archivo.` };

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Volvé a iniciar sesión para importar productos." };
  const { data: membership, error: membershipError } = await supabase
    .from("memberships")
    .select("role,permissions")
    .eq("user_id", user.id)
    .eq("business_id", businessId)
    .is("deleted_at", null)
    .maybeSingle();
  if (membershipError) throw new Error(membershipError.message);
  const typedMembership = membership as MembershipRow | null;
  if (!typedMembership) return { error: "No tenés acceso a este comercio." };
  if (typedMembership.role !== "owner") {
    const permissions = typedMembership.permissions ?? {};
    if (permissions.products_edit_price !== true || permissions.products_edit_stock !== true) {
      return { error: "Para importar productos necesitás permisos para editar precios y stock." };
    }
  }

  // PostgREST sends the filter in the URL. Batch the lookups, then insert all rows together.
  const lookupBatchSize = 100;
  for (let start = 0; start < barcodes.length; start += lookupBatchSize) {
    const { data: existingProducts, error: lookupError } = await supabase
      .from("products")
      .select("barcode")
      .eq("business_id", businessId)
      .in("barcode", barcodes.slice(start, start + lookupBatchSize))
      .limit(1);
    if (lookupError) throw new Error(lookupError.message);
    const existingBarcode = existingProducts?.find((product) => product.barcode)?.barcode;
    if (existingBarcode) return { error: `El código de barras ${existingBarcode} ya existe en este comercio.` };
  }

  const { error } = await supabase.from("products").insert(normalizedRows);
  if (error) throw new Error(error.message);

  revalidatePath("/app/products");
  revalidatePath("/app/onboarding");
  return { imported: normalizedRows.length };
}

async function deleteProductImpl(formData: FormData) {
  const cookieStore = await cookies();
  const businessId = getActiveBusinessId(cookieStore);
  if (!businessId) {
    throw new Error("missing_active_business_id");
  }

  const id = String(formData.get("id") ?? "").trim();
  if (!id) {
    throw new Error("missing_id");
  }

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("products")
    .select("image_path")
    .eq("id", id)
    .eq("business_id", businessId)
    .maybeSingle();

  await deleteProductImage((existing as { image_path?: string | null } | null)?.image_path);
  const { error } = await supabase.from("products").delete().eq("id", id).eq("business_id", businessId);

  if (error) {
    throw new Error(error.message);
  }

  revalidatePath("/app/products");
}

async function updateProductImpl(formData: FormData) {
  const cookieStore = await cookies();
  const businessId = getActiveBusinessId(cookieStore);
  if (!businessId) {
    throw new Error("missing_active_business_id");
  }

  const id = String(formData.get("id") ?? "").trim();
  if (!id) {
    throw new Error("missing_id");
  }

  const name = String(formData.get("name") ?? "").trim();
  if (!name) {
    throw new Error("missing_name");
  }

  const soldByWeight = String(formData.get("sold_by_weight") ?? "off") === "on";
  const imageFile = formData.get("image_file");
  const image = imageFile instanceof File && imageFile.size > 0 ? imageFile : null;

  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getUser();
  const userId = authData.user?.id ?? null;
  const { data: beforeRow, error: exErr } = await supabase
    .from("products")
    .select("*")
    .eq("id", id)
    .eq("business_id", businessId)
    .single();

  if (exErr || !beforeRow) {
    throw new Error(exErr?.message ?? "product_not_found");
  }

  const ex = beforeRow as {
    cost: number;
    price: number;
    stock: number;
    stock_decimal: number | string;
    low_stock_threshold: number;
    low_stock_threshold_decimal: number | string;
    scale_code: string | null;
    iva_code?: string | null;
  };

  const exStockDec = Number(ex.stock_decimal);
  const exMinDec = Number(ex.low_stock_threshold_decimal);

  // Nuevos valores propuestos
  const nextCost = formData.has("cost") ? toNumber(formData.get("cost")) : Number(ex.cost);
  const nextPrice = formData.has("price") ? toNumber(formData.get("price")) : Number(ex.price);
  const submittedVat = productVatPilotEnabled(businessId) ? formData.get("iva_code") : null;
  const vatCode = parseProductVatCode(submittedVat);
  const vatChanged = submittedVat !== null && vatCode !== (ex.iva_code ?? null);
  if (vatChanged && !userId) throw new Error("not_authenticated");

  let stock: number;
  let stock_decimal: number;
  let low_stock_threshold: number;
  let low_stock_threshold_decimal: number;

  if (soldByWeight) {
    stock = 0;
    low_stock_threshold = 0;
    stock_decimal = formData.has("stock_decimal")
      ? toNumber(formData.get("stock_decimal"))
      : Number.isFinite(exStockDec)
        ? exStockDec
        : 0;
    low_stock_threshold_decimal = formData.has("low_stock_threshold_decimal")
      ? toNumber(formData.get("low_stock_threshold_decimal"))
      : Number.isFinite(exMinDec)
        ? exMinDec
        : 0;
  } else {
    stock_decimal = 0;
    low_stock_threshold_decimal = 0;
    stock = formData.has("stock") ? Math.trunc(toNumber(formData.get("stock"))) : Number(ex.stock);
    low_stock_threshold = formData.has("low_stock_threshold")
      ? Math.trunc(toNumber(formData.get("low_stock_threshold")))
      : Number(ex.low_stock_threshold);
  }

  // Validar permisos finos para cambios en precio/stock (solo para empleados que no son dueño)
  if (userId) {
    const { data: membership } = await supabase
      .from("memberships")
      .select("role,permissions")
      .eq("user_id", userId)
      .eq("business_id", businessId)
      .is("deleted_at", null)
      .maybeSingle();

    const typedMembership = membership as MembershipRow | null;
    const role = typedMembership?.role ?? null;
    const perms = typedMembership?.permissions ?? {};

    if (role !== "owner") {
      const priceChanged = nextCost !== Number(ex.cost) || nextPrice !== Number(ex.price);
      const stockChanged =
        stock !== Number(ex.stock) ||
        stock_decimal !== Number(ex.stock_decimal) ||
        low_stock_threshold !== Number(ex.low_stock_threshold) ||
        low_stock_threshold_decimal !== Number(ex.low_stock_threshold_decimal);

      if ((priceChanged || vatChanged) && perms.products_edit_price !== true) {
        throw new Error("forbidden_edit_price");
      }
      if (stockChanged && perms.products_edit_stock !== true) {
        throw new Error("forbidden_edit_stock");
      }
    }
  }

  const scale_code = formData.has("scale_code")
    ? toNullableScaleCode(formData.get("scale_code"))
    : ex.scale_code;
  const currentImagePath = (beforeRow as { image_path?: string | null }).image_path ?? null;
  const currentImageUrl = (beforeRow as { image_url?: string | null }).image_url ?? null;
  const nextImage = image ? await uploadProductImage({ businessId, productId: id, file: image }) : null;
  if (image && currentImagePath && currentImagePath !== nextImage?.imagePath) {
    await deleteProductImage(currentImagePath);
  }

  const { data: afterRow, error } = await supabase
    .from("products")
    .update({
      name,
      image_path: nextImage?.imagePath ?? currentImagePath,
      image_url: nextImage?.imageUrl ?? currentImageUrl,
      barcode: toNullableText(formData.get("barcode")),
      scale_code,
      category: toNullableText(formData.get("category")),
      variant_group: toNullableText(formData.get("variant_group")),
      size: toNullableText(formData.get("size")),
      color: toNullableText(formData.get("color")),
      ...(nextCost !== Number(ex.cost) && { cost: nextCost }),
      ...(nextPrice !== Number(ex.price) && { price: nextPrice }),
      ...(vatChanged && { iva_code: vatCode }),
      expires_at: toNullableDate(formData.get("expires_at")),
      sold_by_weight: soldByWeight,
      stock,
      stock_decimal,
      low_stock_threshold,
      low_stock_threshold_decimal,
      active: String(formData.get("active") ?? "") !== "off",
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("business_id", businessId)
    .select("*")
    .single();

  if (error) {
    throw new Error(error.message);
  }

  const { error: activityErr } = await supabase.rpc("record_product_change_activity", {
    p_product_id: id,
    p_before: beforeRow as Record<string, unknown>,
    p_after: (afterRow ?? beforeRow) as Record<string, unknown>,
  });
  if (activityErr) {
    console.warn("[updateProduct] record_product_change_activity:", activityErr.message);
  }

  revalidatePath("/app/products");
  revalidatePath(`/app/products/${id}`);
  revalidatePath("/app/empleados");
}

export const createProduct = createMonitoredAction(createProductImpl, "products/createProduct");
export const importProducts = createMonitoredAction(importProductsImpl, "products/importProducts");
export const deleteProduct = createMonitoredAction(deleteProductImpl, "products/deleteProduct");
export const updateProduct = createMonitoredAction(updateProductImpl, "products/updateProduct");
