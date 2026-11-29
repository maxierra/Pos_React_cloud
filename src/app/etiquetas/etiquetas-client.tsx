"use client";

import { useState, useCallback } from "react";
import { Plus, Trash2, Printer, Tag, ArrowLeft } from "lucide-react";
import Link from "next/link";

interface Product {
  id: number;
  name: string;
  price: string;
  unit: string;
}

const LABEL_SIZES = [
  { id: "small", label: "Pequeña (5×3 cm)", w: 189, h: 113 },
  { id: "medium", label: "Mediana (7×4 cm)", w: 265, h: 151 },
  { id: "large", label: "Grande (10×5 cm)", w: 378, h: 189 },
] as const;

type LabelSize = typeof LABEL_SIZES[number]["id"];

let nextId = 1;

export function EtiquetasClient() {
  const [storeName, setStoreName] = useState("");
  const [products, setProducts] = useState<Product[]>([
    { id: nextId++, name: "", price: "", unit: "c/u" },
  ]);
  const [size, setSize] = useState<LabelSize>("medium");
  const [printed, setPrinted] = useState(false);

  const addProduct = useCallback(() => {
    setProducts((p) => [...p, { id: nextId++, name: "", price: "", unit: "c/u" }]);
  }, []);

  const removeProduct = useCallback((id: number) => {
    setProducts((p) => p.filter((x) => x.id !== id));
  }, []);

  const updateProduct = useCallback((id: number, field: keyof Omit<Product, "id">, value: string) => {
    setProducts((p) => p.map((x) => x.id === id ? { ...x, [field]: value } : x));
  }, []);

  const handlePrint = () => {
    setPrinted(true);
    setTimeout(() => window.print(), 100);
  };

  const selectedSize = LABEL_SIZES.find((s) => s.id === size)!;
  const filledProducts = products.filter((p) => p.name.trim());

  return (
    <>
      <style>{`
        @media print {
          .no-print { display: none !important; }
          .print-labels { display: flex !important; flex-wrap: wrap; gap: 6px; padding: 10mm; background: white; }
          body { background: white; }
          .et-label { page-break-inside: avoid; border: 1.5px solid #222 !important; box-shadow: none !important; }
        }
        @media screen {
          .print-labels { display: none; }
        }
      `}</style>

      {/* Screen UI */}
      <div className="no-print" style={{ minHeight: "100vh", background: "#061126", color: "#eef4ff", fontFamily: "Inter, Arial, sans-serif" }}>
        {/* Header */}
        <header style={{ borderBottom: "1px solid #1e3a6e", padding: "16px 0", background: "#061126d9", position: "sticky", top: 0, zIndex: 10 }}>
          <div style={{ maxWidth: 1100, margin: "0 auto", padding: "0 20px", display: "flex", alignItems: "center", gap: 16 }}>
            <Link href="/" style={{ display: "flex", alignItems: "center", gap: 8, color: "#aebbd7", fontSize: 13, fontWeight: 700, textDecoration: "none" }}>
              <ArrowLeft size={16} /> Tienda360
            </Link>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginLeft: "auto" }}>
              <Tag size={20} color="#44e7ff" />
              <span style={{ fontWeight: 900, fontSize: 18 }}>Etiquetas de Góndola</span>
            </div>
          </div>
        </header>

        <main style={{ maxWidth: 1100, margin: "0 auto", padding: "32px 20px", display: "grid", gridTemplateColumns: "1fr 1fr", gap: 32, alignItems: "start" }}>
          {/* Left: Form */}
          <section>
            <h1 style={{ fontSize: 28, fontWeight: 900, marginBottom: 6, letterSpacing: "-.04em" }}>
              Imprimí etiquetas gratis
            </h1>
            <p style={{ color: "#aebbd7", fontSize: 15, marginBottom: 28, lineHeight: 1.5 }}>
              Completá los datos, elegí el tamaño y hacé clic en Imprimir. Se abren listas para pegar en la góndola.
            </p>

            {/* Store name */}
            <label style={{ display: "block", marginBottom: 20 }}>
              <span style={{ fontSize: 12, fontWeight: 800, color: "#44e7ff", textTransform: "uppercase", letterSpacing: ".08em" }}>Nombre de tu comercio (opcional)</span>
              <input
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                placeholder="Mi kiosco, Almacén Don Juan…"
                style={inputStyle}
              />
            </label>

            {/* Label size */}
            <div style={{ marginBottom: 24 }}>
              <span style={{ display: "block", fontSize: 12, fontWeight: 800, color: "#44e7ff", textTransform: "uppercase", letterSpacing: ".08em", marginBottom: 10 }}>Tamaño de etiqueta</span>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {LABEL_SIZES.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => setSize(s.id)}
                    style={{
                      border: `1px solid ${size === s.id ? "#44e7ff" : "#2d4a7d"}`,
                      borderRadius: 999,
                      background: size === s.id ? "#0d2a55" : "#0b1831",
                      color: size === s.id ? "#44e7ff" : "#aebbd7",
                      padding: "8px 14px",
                      fontSize: 13,
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Products */}
            <div style={{ marginBottom: 20 }}>
              <span style={{ display: "block", fontSize: 12, fontWeight: 800, color: "#44e7ff", textTransform: "uppercase", letterSpacing: ".08em", marginBottom: 12 }}>Productos</span>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {products.map((p, idx) => (
                  <div key={p.id} style={{ display: "grid", gridTemplateColumns: "1fr auto auto", gap: 8, alignItems: "center" }}>
                    <input
                      value={p.name}
                      onChange={(e) => updateProduct(p.id, "name", e.target.value)}
                      placeholder={`Producto ${idx + 1}`}
                      style={inputStyle}
                    />
                    <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                      <span style={{ color: "#aebbd7", fontSize: 16 }}>$</span>
                      <input
                        value={p.price}
                        onChange={(e) => updateProduct(p.id, "price", e.target.value)}
                        placeholder="0.00"
                        type="text"
                        inputMode="decimal"
                        style={{ ...inputStyle, width: 100 }}
                      />
                    </div>
                    <select
                      value={p.unit}
                      onChange={(e) => updateProduct(p.id, "unit", e.target.value)}
                      style={{ ...inputStyle, width: 70, padding: "11px 8px" }}
                    >
                      <option>c/u</option>
                      <option>kg</option>
                      <option>lt</option>
                      <option>100g</option>
                    </select>
                    {products.length > 1 && (
                      <button onClick={() => removeProduct(p.id)} style={{ background: "none", border: "none", color: "#6b7fab", cursor: "pointer", padding: 4 }}>
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <button
                onClick={addProduct}
                style={{ display: "flex", alignItems: "center", gap: 7, marginTop: 12, border: "1px dashed #2d4a7d", borderRadius: 10, background: "transparent", color: "#aebbd7", padding: "9px 14px", fontSize: 13, fontWeight: 700, cursor: "pointer", width: "100%" }}
              >
                <Plus size={15} /> Agregar producto
              </button>
            </div>

            <button
              onClick={handlePrint}
              disabled={filledProducts.length === 0}
              style={{
                display: "flex", alignItems: "center", justifyContent: "center", gap: 9,
                width: "100%", minHeight: 54, border: "none", borderRadius: 14,
                background: filledProducts.length === 0 ? "#1a2d4a" : "linear-gradient(110deg,#0ccf95,#1db8e7)",
                color: filledProducts.length === 0 ? "#4a6080" : "#031421",
                fontSize: 16, fontWeight: 900, cursor: filledProducts.length === 0 ? "not-allowed" : "pointer",
              }}
            >
              <Printer size={20} />
              {filledProducts.length === 0 ? "Completá al menos un producto" : `Imprimir ${filledProducts.length} etiqueta${filledProducts.length !== 1 ? "s" : ""}`}
            </button>
            {printed && (
              <p style={{ marginTop: 12, color: "#44e7ff", fontSize: 13, textAlign: "center" }}>
                ✓ Se abrió el diálogo de impresión. Usá &ldquo;Imprimir sin márgenes&rdquo; para mejor resultado.
              </p>
            )}
          </section>

          {/* Right: Preview */}
          <section>
            <span style={{ display: "block", fontSize: 12, fontWeight: 800, color: "#44e7ff", textTransform: "uppercase", letterSpacing: ".08em", marginBottom: 16 }}>Vista previa</span>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10, padding: 20, border: "1px solid #1e3a6e", borderRadius: 18, background: "#07142c", minHeight: 200 }}>
              {filledProducts.length === 0 ? (
                <p style={{ color: "#4a6080", fontSize: 14, margin: "auto", textAlign: "center" }}>
                  Completá los datos de los productos para ver la vista previa
                </p>
              ) : (
                filledProducts.map((p) => (
                  <LabelCard key={p.id} name={p.name} price={p.price} unit={p.unit} storeName={storeName} size={selectedSize} />
                ))
              )}
            </div>
            <p style={{ color: "#6b7fab", fontSize: 11, marginTop: 10, textAlign: "center" }}>
              Imprimí y recortá cada etiqueta para pegarla en la góndola.
            </p>
          </section>
        </main>

        {/* CTA section */}
        <section style={{ borderTop: "1px solid #1e3a6e", padding: "48px 20px", textAlign: "center", background: "#07142c" }}>
          <p style={{ color: "#aebbd7", fontSize: 15, marginBottom: 16 }}>
            ¿Querés también controlar el stock y facturar con ARCA?
          </p>
          <Link
            href="/"
            style={{ display: "inline-flex", alignItems: "center", gap: 9, minHeight: 52, border: "none", borderRadius: 14, padding: "12px 24px", background: "linear-gradient(115deg,#0aaee9,#653cff)", color: "#fff", fontSize: 15, fontWeight: 900, textDecoration: "none" }}
          >
            Conocé Tienda360 →
          </Link>
        </section>
      </div>

      {/* Print-only labels */}
      <div className="print-labels">
        {filledProducts.map((p) => (
          <PrintLabel key={p.id} name={p.name} price={p.price} unit={p.unit} storeName={storeName} size={selectedSize} />
        ))}
      </div>
    </>
  );
}

const inputStyle: React.CSSProperties = {
  display: "block",
  width: "100%",
  marginTop: 8,
  border: "1px solid #2d4a7d",
  borderRadius: 10,
  background: "#07142c",
  padding: "11px 13px",
  color: "#fff",
  fontSize: 14,
  outline: "none",
  fontFamily: "inherit",
};

function formatPrice(price: string) {
  if (!price) return "";
  const n = parseFloat(price.replace(",", "."));
  if (isNaN(n)) return price;
  return n.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

interface LabelProps {
  name: string;
  price: string;
  unit: string;
  storeName: string;
  size: typeof LABEL_SIZES[number];
}

function LabelCard({ name, price, unit, storeName, size }: LabelProps) {
  return (
    <div
      className="et-label"
      style={{
        width: size.w,
        height: size.h,
        border: "1.5px solid #2d4a7d",
        borderRadius: 8,
        background: "#fff",
        color: "#07142c",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: "10px 12px 8px",
        boxShadow: "0 4px 14px #0004",
        overflow: "hidden",
        fontFamily: "Inter, Arial, sans-serif",
        flexShrink: 0,
      }}
    >
      {storeName && (
        <div style={{ fontSize: 9, fontWeight: 800, color: "#555", textTransform: "uppercase", letterSpacing: ".08em", borderBottom: "1px solid #e5e5e5", paddingBottom: 4, marginBottom: 4 }}>
          {storeName}
        </div>
      )}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center" }}>
        <p style={{ margin: 0, fontSize: size.id === "small" ? 11 : 13, fontWeight: 800, lineHeight: 1.2, color: "#07142c" }}>
          {name}
        </p>
      </div>
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", marginTop: 6 }}>
        {price ? (
          <div style={{ lineHeight: 1 }}>
            <span style={{ fontSize: 9, fontWeight: 700, color: "#555" }}>$</span>
            <span style={{ fontSize: size.id === "small" ? 22 : size.id === "medium" ? 30 : 36, fontWeight: 900, color: "#07142c", letterSpacing: "-.03em" }}>
              {formatPrice(price)}
            </span>
            <span style={{ fontSize: 9, color: "#555", marginLeft: 3 }}>/ {unit}</span>
          </div>
        ) : (
          <span style={{ fontSize: 11, color: "#aaa" }}>Sin precio</span>
        )}
        <span style={{ fontSize: 7, color: "#aaa", fontStyle: "italic" }}>Tienda360</span>
      </div>
    </div>
  );
}

function PrintLabel({ name, price, unit, storeName, size }: LabelProps) {
  return (
    <div
      className="et-label"
      style={{
        width: size.w,
        height: size.h,
        border: "1.5px solid #000",
        borderRadius: 4,
        background: "#fff",
        color: "#000",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: "8px 10px 6px",
        overflow: "hidden",
        fontFamily: "Arial, sans-serif",
        flexShrink: 0,
      }}
    >
      {storeName && (
        <div style={{ fontSize: 8, fontWeight: 700, color: "#000", textTransform: "uppercase", letterSpacing: ".06em", borderBottom: "1px solid #ccc", paddingBottom: 3, marginBottom: 3 }}>
          {storeName}
        </div>
      )}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center" }}>
        <p style={{ margin: 0, fontSize: size.id === "small" ? 10 : 12, fontWeight: 700, lineHeight: 1.2 }}>
          {name}
        </p>
      </div>
      {price && (
        <div style={{ lineHeight: 1 }}>
          <span style={{ fontSize: 8, fontWeight: 700 }}>$</span>
          <span style={{ fontSize: size.id === "small" ? 20 : size.id === "medium" ? 28 : 34, fontWeight: 900, letterSpacing: "-.03em" }}>
            {formatPrice(price)}
          </span>
          <span style={{ fontSize: 8, marginLeft: 2 }}>/ {unit}</span>
        </div>
      )}
    </div>
  );
}
