import { CustomFields, IndicativeEstimate } from "./types";

const BULK_PRICING: Record<string, { t25: number; t50: number; t200: number }> = {
  "Round-neck T-shirt": { t25: 420, t50: 350, t200: 290 },
  "Polo T-shirt": { t25: 590, t50: 510, t200: 440 },
  Hoodie: { t25: 1150, t50: 980, t200: 850 },
  "Staff Shirt (Formal)": { t25: 780, t50: 690, t200: 610 },
};

const MTM_STARTING_PRICE: Record<string, number> = {
  "Formal Shirt": 1800,
  Trousers: 2400,
  Blazer: 7500,
  "Sherwani / Occasion Wear": 12000,
};

function formatRs(n: number): string {
  return `Rs ${n.toLocaleString("en-IN")}`;
}

/**
 * Computes strictly indicative ranges from the Thread & Co. brief.
 * Rule #1: Never quotes a firm/final price — always requires Meera/Rohit confirmation.
 */
export function computeIndicativeEstimate(fields: CustomFields): IndicativeEstimate {
  const { enquiryType, garmentType, estimatedQuantity, brandingNeeded, timelineUrgency, deliveryLocation, homeVisitRequested } =
    fields;

  const deliveryLabel =
    deliveryLocation === "Bengaluru"
      ? "Free delivery across Bengaluru"
      : "Pan-India courier at cost";

  const rushNote =
    timelineUrgency === "Rush (7–10 days)"
      ? "Rush requested (+30% extra, min 7 days) — subject to Meera's workshop capacity check."
      : undefined;

  if (enquiryType === "Alterations / Fabric Only / Other") {
    return {
      supported: false,
      reasonIfUnsupported:
        "Thread & Co. does not sell fabric only or alter garments we did not make.",
      perPieceRangeLabel: "Not offered",
      indicativeTotalRangeLabel: "Not offered",
      turnaroundLabel: "N/A",
      deliveryLabel,
      disclaimer: "Polite decline triggered automatically.",
    };
  }

  const isBulkItem = garmentType in BULK_PRICING;
  const hasPrintOrEmbroidery = brandingNeeded === "Screen Print" || brandingNeeded === "Embroidery";

  if (
    (enquiryType === "Bulk / Corporate Order" && estimatedQuantity < 25) ||
    (isBulkItem && hasPrintOrEmbroidery && estimatedQuantity < 25)
  ) {
    return {
      supported: false,
      reasonIfUnsupported:
        "Minimum order for bulk or printed/embroidered apparel is 25 pieces (no single-piece printed t-shirts).",
      perPieceRangeLabel: "Min. 25 pcs required",
      indicativeTotalRangeLabel: "Below 25-piece minimum",
      turnaroundLabel: "N/A",
      deliveryLabel,
      disclaimer: "Polite decline triggered automatically per Rule #2.",
    };
  }

  if (enquiryType === "Bulk / Corporate Order" && estimatedQuantity >= 25) {
    const tier = BULK_PRICING[garmentType] ?? BULK_PRICING["Round-neck T-shirt"];
    const basePerPc =
      estimatedQuantity >= 200 ? tier.t200 : estimatedQuantity >= 50 ? tier.t50 : tier.t25;

    let brandMin = 0;
    let brandMax = 0;
    if (brandingNeeded === "Screen Print") {
      brandMin = 40;
      brandMax = 40;
    } else if (brandingNeeded === "Embroidery") {
      brandMin = 90;
      brandMax = 90;
    } else if (brandingNeeded === "Not sure yet") {
      brandMin = 0;
      brandMax = 90;
    }

    const perMin = basePerPc + brandMin;
    const perMax = basePerPc + brandMax;
    const rushMultiplier = timelineUrgency === "Rush (7–10 days)" ? 1.3 : 1;
    const totalMin = Math.round(perMin * estimatedQuantity * rushMultiplier);
    const totalMax = Math.round(perMax * estimatedQuantity * rushMultiplier);

    return {
      supported: true,
      perPieceRangeLabel: perMin === perMax ? `~${formatRs(perMin)} / pc` : `${formatRs(perMin)} – ${formatRs(perMax)} / pc`,
      indicativeTotalRangeLabel:
        totalMin === totalMax ? `~${formatRs(totalMin)} (indicative)` : `${formatRs(totalMin)} – ${formatRs(totalMax)} (indicative)`,
      turnaroundLabel: "12–15 working days after design approval & 50% advance (1 free mock-up; Rs 500/extra revision)",
      deliveryLabel,
      rushNote,
      disclaimer: "Indicative estimate only. Firm quote comes from Meera or Rohit.",
    };
  }

  // Individual Made-to-Measure
  const baseUnit = MTM_STARTING_PRICE[garmentType] ?? 1800;
  const qty = Math.max(1, estimatedQuantity);
  const rushMultiplier = timelineUrgency === "Rush (7–10 days)" ? 1.3 : 1;
  const estStartTotal = Math.round(baseUnit * qty * rushMultiplier);
  const homeVisitWaived = estStartTotal > 10000;
  const homeVisitLabel = homeVisitRequested
    ? homeVisitWaived
      ? "Home measurement visit: Rs 300 WAIVED (order above Rs 10,000)"
      : "Home measurement visit: Rs 300 (waived above Rs 10,000)"
    : "Workshop measurement & fitting (Mon–Sat, 10am–7pm)";

  return {
    supported: true,
    perPieceRangeLabel: `From ${formatRs(baseUnit)} / pc`,
    indicativeTotalRangeLabel: `From ${formatRs(estStartTotal)} (indicative)`,
    turnaroundLabel: "10 days + 1 fitting session before delivery",
    deliveryLabel,
    homeVisitLabel,
    homeVisitWaived,
    rushNote,
    disclaimer: "Indicative starting price only. Firm quote confirmed by Meera or Rohit after fabric selection.",
  };
}
