import { openEtsyFinancialReader, openPrintfulFinancialReader, resolveFinancialStoreId, safeFinancialError } from "./financial-readers";
import { checkedCents, financialId, financialPeriod, inFinancialPeriod, uniqueFinancialRows, type FinancialRow } from "./financial-evidence";
import { receiptObservations, summarizeLedger, summarizeReceipts, summarizeSupplierOrders, supplierObservations, type ReceiptObservation } from "./financial-observations";
import { reconcileOrderCandidates } from "./financial-reconciliation";
import { summarizeFinancialEvidence, type Entry } from "./financial-summary";

type AuditInput = { startDate: string; endDate: string; storeId?: number; excludeSubscriptions?: boolean };
type EvidencePage<T> = {
  records: T[]; count: number | null; nextOffset: number | null; pagination: string; observedAt: string;
};

async function collect<T extends FinancialRow>(load: (offset: number) => Promise<EvidencePage<T>>, key: string) {
  const records: T[] = [];
  const issues = new Set<string>();
  let offset = 0;
  let count: number | null = null;
  let observedAt: string | null = null;
  let complete = false;
  // Cap synchronous MCP work. Smaller audit ranges can be used when Etsy hits a limit.
  for (let page = 0; page < 12; page++) {
    try {
      const result = await load(offset);
      if (page > 0 && result.count !== count) issues.add("provider_count_changed");
      count = result.count;
      observedAt = result.observedAt;
      records.push(...result.records);
      if (result.pagination !== "COUNTED") issues.add("pagination_" + result.pagination.toLowerCase());
      if (result.nextOffset === null) {
        complete = count === records.length;
        break;
      }
      offset = result.nextOffset;
    } catch (error) {
      issues.add(safeFinancialError(error));
      break;
    }
  }
  const unique = uniqueFinancialRows(records, key);
  unique.issues.forEach(issue => issues.add(issue));
  if (!complete) issues.add("incomplete_page_scan");
  return {
    records: unique.records,
    evidence: { count, returned: unique.records.length, observedAt, paginationComplete: complete && !issues.size, issues: [...issues] },
  };
}

async function capture<T>(read: () => Promise<T>) {
  try {
    return { data: await read(), error: null };
  } catch (error) {
    return { data: null, error: safeFinancialError(error) };
  }
}

function activeReceipt(record: FinancialRow) {
  return record.is_paid === true && (record.status === "paid" || record.status === "completed");
}

export async function inspectFinancialAccess(input: AuditInput & { receiptId?: string }) {
  const period = financialPeriod(input.startDate, input.endDate);
  const signal = AbortSignal.timeout(25000);
  const [etsy, printful] = await Promise.all([
    capture(openEtsyFinancialReader),
    capture(async () => {
      const reader = openPrintfulFinancialReader(resolveFinancialStoreId(input.storeId));
      return { reader, store: await reader.store(signal) };
    }),
  ]);
  const checks = await Promise.all([
    etsy.data && capture(() => etsy.data!.page("receipts", { ...period, offset: 0, limit: 1 }, signal)),
    etsy.data && capture(() => etsy.data!.page("payment-account/ledger-entries", { ...period, offset: 0, limit: 1 }, signal)),
    printful.data && capture(() => printful.data!.reader.page(0, 1, signal)),
  ]);
  const [receipts, ledger, orders] = checks;
  const receiptId = input.receiptId ?? financialId(receipts?.data?.records[0]?.receipt_id);
  const orderId = financialId(orders?.data?.records[0]?.id);
  const [payment, orderDetail, statistics] = await Promise.all([
    etsy.data && receiptId ? capture(() => etsy.data!.payments(receiptId, signal)) : null,
    printful.data && orderId ? capture(() => printful.data!.reader.order(orderId, signal)) : null,
    printful.data && capture(() => printful.data!.reader.statistics(period.startDate, period.endDate, signal)),
  ]);
  const state = (check: { data: unknown; error: string | null } | null) => check?.error ?? (check?.data != null ? "READABLE" : "UNTESTED");
  return {
    observedAt: new Date().toISOString(),
    shopId: receipts?.data?.shopId ?? ledger?.data?.shopId ?? null,
    printfulStore: printful.data?.store ?? null,
    access: {
      etsyConnection: state(etsy), etsyReceipts: state(receipts), etsyLedger: state(ledger), etsyPayments: state(payment),
      printfulStore: state(printful), printfulOrders: state(orders), printfulOrderDetail: state(orderDetail), printfulReports: state(statistics),
    },
    firstPageCounts: { etsyReceipts: receipts?.data?.count ?? null, etsyLedger: ledger?.data?.count ?? null, printfulOrders: orders?.data?.count ?? null },
    printfulListIncludesCosts: orders?.data?.records.length ? orders.data.records[0].costs != null : null,
    printfulDetailIncludesCosts: orderDetail?.data ? orderDetail.data.costs != null : null,
    // Expose classification codes and schema signals, never raw provider descriptions.
    sampleLedger: ledger?.data ? summarizeLedger(ledger.data.records) : null,
  };
}

async function boundedDetails<T, R>(items: T[], signal: AbortSignal, read: (item: T) => Promise<R>) {
  const results: Awaited<ReturnType<typeof capture<R>>>[] = [];
  const limit = Math.min(items.length, 80);
  for (let offset = 0; offset < limit && !signal.aborted; offset += 4) {
    results.push(...await Promise.all(items.slice(offset, Math.min(offset + 4, limit)).map(item => capture(() => read(item)))));
  }
  return {
    records: results.flatMap(result => result.data === null ? [] : [result.data]),
    incomplete: items.length !== results.length || results.some(result => result.error),
    errors: [...new Set(results.flatMap(result => result.error ? [result.error] : []))],
  };
}

async function readAuditEvidence(input: AuditInput, detail: boolean) {
  const period = financialPeriod(input.startDate, input.endDate);
  const signal = AbortSignal.timeout(55000);
  const [etsy, printful] = await Promise.all([
    capture(openEtsyFinancialReader),
    capture(async () => {
      const reader = openPrintfulFinancialReader(resolveFinancialStoreId(input.storeId));
      return { reader, store: await reader.store(signal) };
    }),
  ]);
  const [receipts, ledger, supplier, statistics] = await Promise.all([
    etsy.data && collect(offset => etsy.data!.page("receipts", { ...period, offset, limit: 100 }, signal), "receipt_id"),
    detail && etsy.data ? collect(offset => etsy.data!.page("payment-account/ledger-entries", { ...period, offset, limit: 100 }, signal), "entry_id") : null,
    printful.data && collect(offset => printful.data!.reader.page(offset, 100, signal), "id"),
    detail && printful.data ? capture(() => printful.data!.reader.statistics(period.startDate, period.endDate, signal)) : null,
  ]);
  const receiptRows = (receipts?.records ?? []).filter(receipt => inFinancialPeriod(receipt.created_timestamp, period));
  const ledgerRows = (ledger?.records ?? []).filter(entry => inFinancialPeriod(entry.created_timestamp ?? entry.create_date, period));
  const supplierRows = (supplier?.records ?? []).filter(order => (
    inFinancialPeriod(order.created, period) || !Number.isSafeInteger(order.created)
  ));
  const [payments, costDetails] = await Promise.all([
    detail && etsy.data ? boundedDetails(receiptRows.filter(activeReceipt), signal, receipt => (
      etsy.data!.payments(financialId(receipt.receipt_id)!, signal)
    )) : null,
    detail && printful.data ? boundedDetails(supplierRows.filter(order => order.status === "fulfilled" && (
      !order.costs || (order.costs as FinancialRow).total == null
    )), signal, order => printful.data!.reader.order(financialId(order.id)!, signal)) : null,
  ]);
  const costsById = new Map(costDetails?.records.map(order => [order.id, order]));
  const paymentRows = uniqueFinancialRows(payments?.records.flat() ?? [], "payment_id");
  const paymentsByReceipt = new Map<string, FinancialRow[]>();
  for (const payment of paymentRows.records) {
    const id = financialId(payment.receipt_id);
    if (!id) continue;
    const group = paymentsByReceipt.get(id) ?? [];
    group.push(payment);
    paymentsByReceipt.set(id, group);
  }
  const gaps = new Set(["external_id_convention_not_attested"]);
  if (period.periodInProgress) gaps.add("reporting_period_in_progress");
  if (detail) {
    gaps.add("etsy_ledger_classification_not_attested");
    gaps.add("printful_billing_credits_and_adjustments_not_attested");
    gaps.add("period_operating_profit_and_cash_flow_not_attested");
  }
  if (!receipts?.evidence.paginationComplete) gaps.add("etsy_receipts_incomplete");
  if (detail && !ledger?.evidence.paginationComplete) gaps.add("etsy_ledger_incomplete");
  if (!supplier?.evidence.paginationComplete) gaps.add("printful_orders_incomplete");
  if (receiptRows.length !== receipts?.records.length && receipts) gaps.add("etsy_receipt_date_mismatch");
  if (ledgerRows.length !== ledger?.records.length && ledger) gaps.add("etsy_ledger_date_mismatch");
  if (supplier?.records.some(order => !Number.isSafeInteger(order.created))) gaps.add("printful_order_creation_date_missing");
  if (payments?.incomplete || paymentRows.issues.length) gaps.add("etsy_payment_details_incomplete");
  if (costDetails?.incomplete) gaps.add("printful_cost_details_incomplete");
  if (receiptRows.some(receipt => !activeReceipt(receipt))) gaps.add("non_paid_or_canceled_receipts_require_review");
  const supplierOrders = (supplier?.records ?? []).map(order => costsById.get(order.id) ?? order);
  const paidReceipts = receiptRows.filter(activeReceipt);
  const receiptIds = new Set(paidReceipts.map(receipt => financialId(receipt.receipt_id)));
  const reconciliation = reconcileOrderCandidates(paidReceipts, supplierOrders.filter(order => (
    inFinancialPeriod(order.created, period) || receiptIds.has(financialId(order.external_id))
  )));
  const observedReceipts = paidReceipts.map(receipt => receiptObservations(receipt, paymentsByReceipt.get(financialId(receipt.receipt_id)!) ?? [], period));
  const supplierCosts = supplierOrders.filter(order => inFinancialPeriod(order.created, period)).map(supplierObservations);
  return {
    period,
    gaps: [...gaps],
    evidence: {
      receipts: receipts?.evidence ?? { issues: [etsy.error] },
      ledger: detail ? ledger?.evidence ?? { issues: [etsy.error] } : null,
      printful: { store: printful.data?.store ?? null, ...(supplier?.evidence ?? { issues: [printful.error] }) },
      paymentDetails: payments ? { errors: payments.errors, issueCodes: paymentRows.issues } : null,
      costDetails: costDetails ? { errors: costDetails.errors } : null,
    },
    receipts: observedReceipts,
    ledger: summarizeLedger(ledgerRows),
    supplierCosts,
    allSupplierCosts: supplierOrders.map(supplierObservations),
    statistics,
    reconciliation,
  };
}

export async function reconcileCommerceOrders(input: AuditInput) {
  const { period, evidence, gaps, reconciliation } = await readAuditEvidence(input, false);
  return { period, evidence, ...reconciliation, gaps: [...new Set([...gaps, ...reconciliation.gaps])] };
}

function orderObservations(receipts: ReceiptObservation[], candidates: Awaited<ReturnType<typeof readAuditEvidence>>["reconciliation"]["candidates"], supplier: ReturnType<typeof supplierObservations>[]) {
  const candidateByReceipt = new Map(candidates.map(candidate => [candidate.receiptId, candidate]));
  const supplierById = new Map(supplier.map(order => [order.orderId, order]));
  return receipts.map(receipt => {
    const candidate = candidateByReceipt.get(receipt.receiptId!);
    const cost = candidate?.state === "EXACT_ID_CANDIDATE" ? supplierById.get(candidate.supplierOrderIds[0]) : null;
    const entries: Entry[] = [];
    const { netRevenueCents, processingFeeCents } = receipt;
    const canEstimate = netRevenueCents !== null && processingFeeCents !== null &&
      (receipt.fulfillment === "digital" && !candidate || cost?.totalCents != null);
    if (canEstimate) {
      entries.push({ source: "etsy", id: "revenue", category: "revenue", currency: "USD", cents: netRevenueCents! });
      entries.push({ source: "etsy", id: "processing", category: "etsy_fee", currency: "USD", cents: processingFeeCents! });
      if (cost?.totalCents != null) entries.push({ source: "printful", id: "cost", category: "supplier_cost", currency: "USD", cents: cost.totalCents });
    }
    return {
      ...receipt,
      supplierCandidate: candidate ?? null,
      supplierCandidateCostCents: cost?.totalCents ?? null,
      shippingDifferenceBeforeRefundsCandidateCents: cost?.shippingCents != null && receipt.customerShippingBeforeRefundsCents !== null
        ? checkedCents(receipt.customerShippingBeforeRefundsCents, -cost.shippingCents) : null,
      contributionBeforeUnattributedCostsCents: canEstimate ? summarizeFinancialEvidence(entries, []).observedContributionCents : null,
      verifiedContributionCents: null,
    };
  });
}

export async function auditCommerceProfit(input: AuditInput) {
  const data = await readAuditEvidence(input, true);
  const { period, evidence, reconciliation, statistics } = data;
  const orders = orderObservations(data.receipts, reconciliation.candidates, data.allSupplierCosts);
  const gaps = new Set([...data.gaps, ...reconciliation.gaps]);
  if (orders.some(order => order.netRevenueCents === null)) gaps.add("receipt_amounts_or_retained_refunds_unresolved");
  if (orders.some(order => order.processingFeeCents === null)) gaps.add("order_processing_fees_unresolved");
  if (data.supplierCosts.some(order => order.totalCents === null || !order.agreesWithTotal)) gaps.add("printful_cost_breakdown_unresolved");
  if (statistics?.error) gaps.add("printful_comparison_unavailable");
  return {
    status: "PROVISIONAL" as const,
    period,
    evidence,
    currency: "USD",
    orderCohort: {
      basis: "Etsy receipt creation; settled processing fees as of the reporting cutoff where available",
      totals: summarizeReceipts(orders),
      byFulfillment: Object.fromEntries((["physical", "digital", "mixed", "unknown"] as const).map(kind => (
        [kind, summarizeReceipts(orders.filter(order => order.fulfillment === kind))]
      ))),
      orders,
    },
    shopPeriod: {
      basis: "Etsy ledger entry creation; Printful costs shown separately by supplier order creation",
      operatingContributionCents: null,
      profitMargin: null,
      subscriptionsExcluded: input.excludeSubscriptions ?? true,
      subscriptionCostsCents: null,
      etsyAdsCents: null, etsyOffsiteAdsCents: null,
      ledger: data.ledger,
      printfulOrderCosts: summarizeSupplierOrders(data.supplierCosts),
      printfulReported: statistics?.data ?? null,
    },
    reconciliation,
    gaps: [...gaps],
  };
}

export async function getProductProfitability(input: AuditInput & { listingId?: string }) {
  const audit = await auditCommerceProfit(input);
  const groups = new Map<string, typeof audit.orderCohort.orders>();
  for (const order of audit.orderCohort.orders) {
    if (!order.listingId || (input.listingId && input.listingId !== order.listingId)) continue;
    const group = groups.get(order.listingId) ?? [];
    group.push(order);
    groups.set(order.listingId, group);
  }
  return {
    status: audit.status, period: audit.period, evidence: audit.evidence, gaps: audit.gaps,
    basis: "Single-listing paid receipts only; no allocation of mixed-listing costs or shop-wide expenses",
    unallocatedOrders: audit.orderCohort.orders.filter(order => !order.listingId).length,
    listings: [...groups].map(([listingId, orders]) => {
      const observed = orders.map(order => order.contributionBeforeUnattributedCostsCents).filter(value => value !== null);
      return {
        listingId, totals: summarizeReceipts(orders), ordersWithCandidateContribution: observed.length,
        observedContributionBeforeUnattributedCostsCents: observed.length ? checkedCents(...observed) : null,
        verifiedContributionCents: null,
      };
    }),
  };
}

export async function getFinancialAnomalies(input: AuditInput) {
  const audit = await auditCommerceProfit(input);
  return {
    status: audit.status, period: audit.period, evidence: audit.evidence, gaps: audit.gaps,
    reconciliation: audit.reconciliation,
    unattributedLedgerTypes: audit.shopPeriod.ledger.groups,
    candidateShippingLosses: audit.orderCohort.orders.filter(order => (order.shippingDifferenceBeforeRefundsCandidateCents ?? 0) < 0)
      .map(order => ({ receiptId: order.receiptId, country: order.country, candidateDifferenceCents: order.shippingDifferenceBeforeRefundsCandidateCents })),
  };
}
