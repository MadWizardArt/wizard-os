import { checkedCents, etsyUsd, financialId, inFinancialPeriod, printfulUsd, type FinancialPeriod, type FinancialRow } from "./financial-evidence.ts";

type Fulfillment = "physical" | "digital" | "mixed" | "unknown";

function positiveCents(value: unknown) {
  const cents = etsyUsd(value);
  return cents !== null && cents >= 0 ? cents : null;
}

function sumObserved(values: (number | null)[]) {
  const observed = values.filter((value): value is number => value !== null);
  return observed.length ? checkedCents(...observed) : null;
}

function fulfillmentType(transactions: FinancialRow[]): Fulfillment {
  if (!transactions.length || transactions.some(item => typeof item.is_digital !== "boolean")) return "unknown";
  const kinds = new Set(transactions.map(item => item.is_digital));
  return kinds.size === 2 ? "mixed" : kinds.has(true) ? "digital" : "physical";
}

export function receiptObservations(receipt: FinancialRow, payments: FinancialRow[], period: FinancialPeriod) {
  const items: FinancialRow[] = Array.isArray(receipt.transactions) ? receipt.transactions : [];
  const listingIds = [...new Set(items.map(item => financialId(item.listing_id)))];
  const listingId = listingIds.length === 1 ? listingIds[0] : null;
  const recordedRefunds: FinancialRow[] | null = Array.isArray(receipt.refunds) ? receipt.refunds : null;
  const refundsInPeriod = recordedRefunds?.filter(refund => inFinancialPeriod(refund.created_timestamp, period)) ?? [];
  const unresolvedRefund = !recordedRefunds || recordedRefunds.some(refund => (
    !Number.isSafeInteger(refund.created_timestamp) ||
    (refund.created_timestamp as number) <= period.maxCreated
  ));
  const grossMerchandiseCents = positiveCents(receipt.total_price);
  const discountCents = positiveCents(receipt.discount_amt);
  const subtotalCents = positiveCents(receipt.subtotal);
  const validSubtotal = grossMerchandiseCents !== null && discountCents !== null &&
    grossMerchandiseCents - discountCents === subtotalCents;
  const netMerchandiseBeforeRefundsCents = validSubtotal ? subtotalCents : null;
  const customerShippingBeforeRefundsCents = positiveCents(receipt.total_shipping_cost);
  const giftWrapCents = positiveCents(receipt.gift_wrap_price);
  const matchingPayments = payments.filter(payment => financialId(payment.receipt_id) === financialId(receipt.receipt_id));
  const payment = matchingPayments.length === 1 ? matchingPayments[0] : undefined;
  // Adjusted fees are a snapshot. A post-close update cannot establish the fee at close.
  const processingFeeCents = payment?.status === "settled" && inFinancialPeriod(payment.updated_timestamp, period)
    ? positiveCents(payment.adjusted_fees)
    : null;
  const originalProcessingFee = processingFeeCents === null ? null : positiveCents(payment?.amount_fees);
  const processingFeeCreditCents = originalProcessingFee !== null && processingFeeCents !== null &&
    originalProcessingFee >= processingFeeCents ? originalProcessingFee - processingFeeCents : null;
  const beforeRefunds = [netMerchandiseBeforeRefundsCents, customerShippingBeforeRefundsCents, giftWrapCents];
  const [merchandise, shipping, giftWrap] = beforeRefunds;
  const netRevenueCents = !unresolvedRefund && merchandise !== null && shipping !== null && giftWrap !== null
    ? checkedCents(merchandise, shipping, giftWrap)
    : null;
  return {
    receiptId: financialId(receipt.receipt_id),
    status: receipt.status,
    fulfillment: fulfillmentType(items),
    listingId,
    country: receipt.country_iso,
    grossMerchandiseCents,
    discountCents,
    netMerchandiseBeforeRefundsCents,
    customerShippingBeforeRefundsCents,
    giftWrapCents,
    buyerRefundRecordsInPeriod: refundsInPeriod.length,
    observedBuyerRefundCents: sumObserved(refundsInPeriod.map(refund => positiveCents(refund.amount))),
    processingFeeCents,
    processingFeeCreditCents,
    netRevenueCents,
  };
}

export type ReceiptObservation = ReturnType<typeof receiptObservations>;

export function summarizeReceipts(receipts: ReceiptObservation[]) {
  const fields = ["grossMerchandiseCents", "discountCents", "netMerchandiseBeforeRefundsCents",
    "customerShippingBeforeRefundsCents", "giftWrapCents", "observedBuyerRefundCents",
    "processingFeeCents", "processingFeeCreditCents", "netRevenueCents"] as const;
  return {
    orders: receipts.length,
    currency: "USD",
    observedCents: Object.fromEntries(fields.map(field => [field, sumObserved(receipts.map(receipt => receipt[field]))])),
    missingByField: Object.fromEntries(fields.filter(field => field !== "observedBuyerRefundCents")
      .map(field => [field, receipts.filter(receipt => receipt[field] === null).length])),
    buyerRefundRecordsInPeriod: receipts.reduce((count, receipt) => count + receipt.buyerRefundRecordsInPeriod, 0),
  };
}

export function supplierObservations(order: FinancialRow) {
  const costs = order.costs as FinancialRow | null;
  const usd = order.status === "fulfilled" && costs?.currency === "USD" ? costs : null;
  const productionCents = printfulUsd(usd?.subtotal);
  const shippingCents = printfulUsd(usd?.shipping);
  const taxCents = printfulUsd(usd?.tax);
  const vatCents = printfulUsd(usd?.vat);
  const discountCents = printfulUsd(usd?.discount);
  const totalCents = printfulUsd(usd?.total);
  const other = [usd?.digitization, usd?.additional_fee, usd?.fulfillment_fee, usd?.retail_delivery_fee].map(printfulUsd);
  const otherCents = other.every(value => value !== null) ? checkedCents(...other as number[]) : null;
  const agreesWithTotal = [productionCents, shippingCents, taxCents, vatCents, discountCents, otherCents, totalCents]
    .every(value => value !== null) && checkedCents(productionCents!, shippingCents!, taxCents!, vatCents!, otherCents!, -discountCents!) === totalCents;
  return {
    orderId: financialId(order.id), status: order.status, currency: costs?.currency ?? null,
    productionCents, shippingCents, taxCents, vatCents, discountCents, otherCents, totalCents, agreesWithTotal,
  };
}

export function summarizeSupplierOrders(orders: ReturnType<typeof supplierObservations>[]) {
  const fields = ["productionCents", "shippingCents", "taxCents", "vatCents", "discountCents", "otherCents", "totalCents"] as const;
  return {
    orders: orders.length,
    currency: "USD",
    observedCents: Object.fromEntries(fields.map(field => [field, sumObserved(orders.map(order => order[field]))])),
    missingOrderTotals: orders.filter(order => order.totalCents === null).length,
    unreconciledBreakdowns: orders.filter(order => order.totalCents !== null && !order.agreesWithTotal).length,
  };
}

// Signed evidence makes unknown fees/credits visible without guessing which
// ledger types correspond to sales, transfers, ads, refunds, or subscriptions.
export function summarizeLedger(entries: FinancialRow[]) {
  const groups = new Map<string, { currency: string; ledgerType: string; referenceType: string; entries: number; debitsRaw: number; creditsRaw: number }>();
  let invalidEntries = 0;
  for (const entry of entries) {
    const amount = entry.amount;
    if (typeof amount !== "number" || !Number.isSafeInteger(amount) || typeof entry.currency !== "string") {
      invalidEntries++;
      continue;
    }
    const ledgerType = typeof entry.ledger_type === "string" ? entry.ledger_type : "unknown";
    const referenceType = typeof entry.reference_type === "string" ? entry.reference_type : "unknown";
    const key = JSON.stringify([entry.currency, ledgerType, referenceType]);
    const group = groups.get(key) ?? { currency: entry.currency, ledgerType, referenceType, entries: 0, debitsRaw: 0, creditsRaw: 0 };
    group.entries++;
    if (amount < 0) group.debitsRaw = checkedCents(group.debitsRaw, -amount);
    else group.creditsRaw = checkedCents(group.creditsRaw, amount);
    groups.set(key, group);
  }
  return { groups: [...groups.values()], invalidEntries };
}
