const rates = {
  gravado_0: { id: 3, basisPoints: 0 },
  gravado_105: { id: 4, basisPoints: 1050 },
  gravado_21: { id: 5, basisPoints: 2100 },
  gravado_27: { id: 6, basisPoints: 2700 },
  gravado_5: { id: 8, basisPoints: 500 },
  gravado_25: { id: 9, basisPoints: 250 },
} as const;

export function buildVoucherVat(
  items: Array<{ gross: number; vatCode: string | null }>,
  total: number
) {
  const grossByCode = new Map<string, number>();
  for (const item of items) {
    const code = item.vatCode ?? "gravado_21";
    grossByCode.set(code, (grossByCode.get(code) ?? 0) + Math.round(item.gross * 100));
  }

  const sourceTotal = [...grossByCode.values()].reduce((sum, value) => sum + value, 0);
  const totalCents = Math.round(total * 100);
  if (sourceTotal <= 0 || !Number.isSafeInteger(totalCents) || totalCents <= 0) {
    throw new Error("El total de la venta debe ser mayor que cero para calcular IVA.");
  }

  let grossSoFar = 0;
  let allocated = 0;
  let net = 0;
  let exempt = 0;
  let nonTaxable = 0;
  let vat = 0;
  const ratesApplied: Array<{ Id: number; BaseImp: number; Importe: number }> = [];

  for (const [code, sourceGross] of [...grossByCode.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    grossSoFar += sourceGross;
    const nextAllocation = Math.round((grossSoFar / sourceTotal) * totalCents);
    const gross = nextAllocation - allocated;
    allocated = nextAllocation;
    if (code === "exento") {
      exempt += gross;
    } else if (code === "no_gravado") {
      nonTaxable += gross;
    } else {
      if (!Object.hasOwn(rates, code)) throw new Error(`Alícuota de IVA desconocida: ${code}`);
      if (gross === 0) continue;
      const rate = rates[code as keyof typeof rates];
      const base = Math.round(gross * 10000 / (10000 + rate.basisPoints));
      const tax = gross - base;
      net += base;
      vat += tax;
      ratesApplied.push({ Id: rate.id, BaseImp: base / 100, Importe: tax / 100 });
    }
  }

  return {
    ImpNeto: net / 100,
    ImpOpEx: exempt / 100,
    ImpTotConc: nonTaxable / 100,
    ImpIVA: vat / 100,
    ImpTrib: 0,
    ...(ratesApplied.length > 0 ? { Iva: ratesApplied } : {}),
  };
}
