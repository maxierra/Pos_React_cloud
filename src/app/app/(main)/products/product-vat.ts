export const defaultProductVatCode = "gravado_21";

export const productVatOptions = [
  { value: defaultProductVatCode, label: "21 %" },
  { value: "gravado_105", label: "10,5 %" },
  { value: "gravado_27", label: "27 %" },
  { value: "gravado_5", label: "5 %" },
  { value: "gravado_25", label: "2,5 %" },
  { value: "gravado_0", label: "Gravado al 0 %" },
  { value: "exento", label: "Exento" },
  { value: "no_gravado", label: "No gravado" },
] as const;

export function productVatPilotEnabled(businessId: string) {
  return process.env.NODE_ENV === "development" && businessId === "5236b763-26ae-4620-b498-2554194b6e7c";
}
