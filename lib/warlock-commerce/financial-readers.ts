// Only the authenticated Warlock operator may invoke these provider reads.
import { etsyHeaders } from "../etsy-client";
import { getWarlockEtsyOperatorContext } from "../warlock-auth";
import { financialId, pagePosition, type FinancialRow } from "./financial-evidence";

type EtsySource = "receipts" | "payment-account/ledger-entries";
export type EtsyPage = { minCreated: number; maxCreated: number; offset: number; limit: number };

function row(value: unknown): FinancialRow {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw Error("finance_invalid_response");
  return value as FinancialRow;
}

function rows(value: unknown) {
  if (!Array.isArray(value)) throw Error("finance_invalid_response");
  return value.map(row);
}

function integers<K extends string>(record: FinancialRow, keys: K[]) {
  return Object.fromEntries(keys.map(key => [key, Number.isSafeInteger(record[key]) ? record[key] : null])) as Record<K, number | null>;
}

function ids<K extends string>(record: FinancialRow, keys: K[]) {
  return Object.fromEntries(keys.map(key => [key, financialId(record[key])])) as Record<K, string | null>;
}

function code(value: unknown, format = /^[a-z][a-z_]{0,63}$/) {
  return typeof value === "string" && format.test(value) ? value : null;
}

function money(value: unknown) {
  if (value == null) return null;
  const data = row(value);
  return { ...integers(data, ["amount", "divisor"]), currency_code: code(data.currency_code, /^[A-Z]{3}$/) };
}

function moneyFields(record: FinancialRow, keys: string[]) {
  return Object.fromEntries(keys.map(key => [key, money(record[key])]));
}

function receipt(record: FinancialRow) {
  return {
    ...ids(record, ["receipt_id"]),
    ...integers(record, ["created_timestamp", "updated_timestamp"]),
    status: code(record.status, /^(paid|completed|open|payment processing|canceled)$/),
    country_iso: code(record.country_iso, /^[A-Z]{2}$/),
    is_paid: typeof record.is_paid === "boolean" ? record.is_paid : null,
    ...moneyFields(record, ["grandtotal", "subtotal", "total_price", "total_shipping_cost", "total_tax_cost", "total_vat_cost", "discount_amt", "gift_wrap_price"]),
    transactions: Array.isArray(record.transactions) ? rows(record.transactions).map(item => ({
      ...ids(item, ["transaction_id", "listing_id"]),
      ...integers(item, ["quantity"]),
      is_digital: typeof item.is_digital === "boolean" ? item.is_digital : null,
      price: money(item.price),
    })) : null,
    refunds: Array.isArray(record.refunds) ? rows(record.refunds).map(refund => ({
      ...integers(refund, ["created_timestamp"]),
      status: code(refund.status),
      amount: money(refund.amount),
    })) : null,
  };
}

function adjustment(record: FinancialRow) {
  return {
    ...ids(record, ["payment_adjustment_id", "payment_id"]),
    ...integers(record, ["created_timestamp", "updated_timestamp"]),
    status: code(record.status),
    is_success: typeof record.is_success === "boolean" ? record.is_success : null,
    ...integers(record, ["total_adjustment_amount", "shop_total_adjustment_amount", "total_fee_adjustment_amount"]),
  };
}

function ledgerEntry(record: FinancialRow) {
  return {
    ...ids(record, ["entry_id", "ledger_id", "reference_id", "parent_entry_id"]),
    ...integers(record, ["sequence_number", "amount", "balance", "create_date", "created_timestamp"]),
    currency: code(record.currency, /^[A-Z]{3}$/),
    ledger_type: code(record.ledger_type),
    reference_type: code(record.reference_type),
    payment_adjustments: Array.isArray(record.payment_adjustments) ? rows(record.payment_adjustments).map(adjustment) : null,
  };
}

function payment(record: FinancialRow) {
  return {
    ...ids(record, ["payment_id", "receipt_id"]),
    ...integers(record, ["created_timestamp", "shipped_timestamp", "updated_timestamp"]),
    status: code(record.status),
    currency: code(record.currency, /^[A-Z]{3}$/),
    shop_currency: code(record.shop_currency, /^[A-Z]{3}$/),
    ...moneyFields(record, ["amount_gross", "amount_fees", "posted_gross", "posted_fees", "adjusted_gross", "adjusted_fees"]),
    payment_adjustments: Array.isArray(record.payment_adjustments) ? rows(record.payment_adjustments).map(adjustment) : null,
  };
}

async function read(url: string, headers: HeadersInit, provider: string, signal?: AbortSignal) {
  const timeout = AbortSignal.timeout(10000);
  try {
    const response = await fetch(url, {
      method: "GET", headers, cache: "no-store", redirect: "error",
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    if (!response.ok) throw Error(provider + "_http_" + response.status);
    return row(await response.json());
  } catch (error) {
    if (error instanceof Error && /^((etsy|printful)_http_\d{3}|finance_invalid_response)$/.test(error.message)) throw error;
    throw Error(provider + "_unavailable");
  }
}

function validatePage(offset: number, limit: number) {
  if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw Error("finance_invalid_page");
  }
}

export async function openEtsyFinancialReader() {
  const { auth, shopId } = await getWarlockEtsyOperatorContext();
  const headers = etsyHeaders(auth.session.access_token);
  const base = "https://api.etsy.com/v3/application/shops/" + shopId + "/";
  return {
    async page(kind: EtsySource, p: EtsyPage, signal?: AbortSignal) {
      validatePage(p.offset, p.limit);
      if (!Number.isSafeInteger(p.minCreated) || !Number.isSafeInteger(p.maxCreated) ||
          p.minCreated < 946684800 || p.maxCreated < p.minCreated) throw Error("finance_invalid_page");
      if (kind !== "receipts" && kind !== "payment-account/ledger-entries") throw Error("finance_path_rejected");
      const query = new URLSearchParams({
        min_created: String(p.minCreated), max_created: String(p.maxCreated), offset: String(p.offset), limit: String(p.limit),
      });
      if (kind === "receipts") {
        query.set("sort_on", "receipt_id");
        query.set("sort_order", "asc");
      }
      const body = await read(base + kind + "?" + query, headers, "etsy", signal);
      const records: FinancialRow[] = rows(body.results).map(record => kind === "receipts" ? receipt(record) : ledgerEntry(record));
      return {
        source: "Etsy " + kind, shopId, observedAt: new Date().toISOString(), offset: p.offset, limit: p.limit,
        records, ...pagePosition(p.offset, p.limit, records.length, body.count),
      };
    },
    async payments(receiptId: string, signal?: AbortSignal) {
      if (!financialId(receiptId)) throw Error("finance_invalid_receipt");
      const body = await read(base + "receipts/" + receiptId + "/payments", headers, "etsy", signal);
      return rows(body.results).map(payment);
    },
  };
}

export async function readEtsyFinancialPage(kind: EtsySource, input: EtsyPage) {
  return (await openEtsyFinancialReader()).page(kind, input);
}

function printfulCost(value: unknown) {
  if (value == null) return null;
  const data = row(value);
  const fields = ["subtotal", "discount", "shipping", "digitization", "additional_fee", "fulfillment_fee", "retail_delivery_fee", "tax", "vat", "total"];
  return {
    ...Object.fromEntries(fields.map(key => [key, code(data[key], /^\d{1,12}(?:\.\d{1,2})?$/)])),
    currency: code(data.currency, /^[A-Z]{3}$/),
  };
}

function supplierOrder(record: FinancialRow) {
  return {
    ...ids(record, ["id", "store"]),
    // Only numeric external references are candidates for Etsy receipt reconciliation.
    external_id: financialId(record.external_id),
    has_non_numeric_external_id: record.external_id != null && !financialId(record.external_id),
    status: code(record.status, /^(draft|inreview|pending|failed|canceled|inprocess|onhold|partial|fulfilled|archived)$/),
    ...integers(record, ["created", "updated"]),
    costs: printfulCost(record.costs),
  };
}

export function openPrintfulFinancialReader(storeId: number) {
  if (!Number.isSafeInteger(storeId) || storeId < 1) throw Error("finance_invalid_store");
  const token = process.env.PRINTFUL_PRIVATE_TOKEN?.trim();
  if (!token) throw Error("printful_token_missing");
  const headers = { Authorization: "Bearer " + token, "X-PF-Store-Id": String(storeId) };
  const base = "https://api.printful.com/";
  return {
    async store(signal?: AbortSignal) {
      const body = await read(base + "stores", { Authorization: headers.Authorization }, "printful", signal);
      const store = rows(body.result).find(item => financialId(item.id) === String(storeId));
      if (store?.type !== "etsy") throw Error("finance_printful_store_not_etsy");
      return { storeId, type: "etsy" as const };
    },
    async page(offset: number, limit: number, signal?: AbortSignal) {
      validatePage(offset, limit);
      const query = new URLSearchParams({ offset: String(offset), limit: String(limit) });
      const body = await read(base + "orders?" + query, headers, "printful", signal);
      const records = rows(body.result).map(supplierOrder);
      const paging = body.paging == null ? null : row(body.paging);
      const result = pagePosition(offset, limit, records.length, paging?.total);
      if ((paging && paging.offset !== offset) || records.some(order => order.store !== String(storeId))) {
        throw Error("finance_printful_store_or_page_mismatch");
      }
      return { source: "Printful orders API", storeId, observedAt: new Date().toISOString(), offset, limit, records, ...result };
    },
    async order(id: string, signal?: AbortSignal) {
      if (!financialId(id)) throw Error("finance_invalid_order");
      const body = await read(base + "orders/" + id, headers, "printful", signal);
      const order = supplierOrder(row(body.result));
      if (order.id !== id || order.store !== String(storeId)) throw Error("finance_printful_store_or_page_mismatch");
      return order;
    },
    async statistics(startDate: string, endDate: string, signal?: AbortSignal) {
      const query = new URLSearchParams({ date_from: startDate, date_to: endDate, report_types: "profit,printful_costs" });
      const body = await read(base + "reports/statistics?" + query, headers, "printful", signal);
      const report = rows(row(body.result).store_statistics).find(item => financialId(item.store_id) === String(storeId));
      if (!report) throw Error("finance_printful_report_missing");
      return {
        currency: code(report.currency, /^[A-Z]{3}$/),
        reportedProfit: typeof row(report.profit).value === "number" ? row(report.profit).value : null,
        reportedCosts: typeof row(report.printful_costs).value === "number" ? row(report.printful_costs).value : null,
        source: "Printful Reports API; provider reporting date and scope",
      };
    },
  };
}

export async function readPrintfulFinancialPage(input: { storeId?: number; offset: number; limit: number }) {
  const reader = openPrintfulFinancialReader(resolveFinancialStoreId(input.storeId));
  await reader.store();
  return reader.page(input.offset, input.limit);
}

export function resolveFinancialStoreId(requested?: number) {
  const storeId = requested ?? Number(process.env.PRINTFUL_STORE_ID);
  if (!Number.isSafeInteger(storeId) || storeId < 1) throw Error("finance_invalid_store");
  return storeId;
}

export function safeFinancialError(error: unknown) {
  if (error instanceof Error && /^(?:finance_[a-z_]+|(?:printful|etsy)_http_\d{3}|(?:printful|etsy)_unavailable|printful_token_missing|etsy_not_connected|etsy_shop_not_allowed|etsy_token_refresh_failed|etsy_shop_lookup_failed|warlock_shop_id_missing)$/.test(error.message)) {
    return error.message;
  }
  return "finance_read_failed";
}
