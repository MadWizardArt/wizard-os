import test from "node:test";
import assert from "node:assert/strict";
import { summarizeFinancialEvidence } from "../lib/warlock-commerce/financial-summary.ts";
import { reconcileOrderCandidates } from "../lib/warlock-commerce/financial-reconciliation.ts";
import { etsyUsd, financialPeriod, pagePosition, printfulUsd, uniqueFinancialRows } from "../lib/warlock-commerce/financial-evidence.ts";
import { receiptObservations, summarizeLedger, supplierObservations } from "../lib/warlock-commerce/financial-observations.ts";
const entry=(id,category,cents,source="etsy")=>({id,category,cents,source,currency:"USD"});
test("profit excludes subscriptions, taxes and transfers; counts offsite ads",()=>{
 const r=summarizeFinancialEvidence([entry("1","revenue",10000),entry("2","refund",500),entry("3","etsy_fee",1000),entry("4","etsy_ads",400),entry("5","offsite_ads",1200),entry("6","supplier_cost",3000,"printful"),entry("7","supplier_credit",200,"printful"),entry("8","subscription",1000),entry("9","customer_tax",800),entry("10","transfer",4000)],[]);
 assert.equal(r.observedContributionCents,4100);
 assert.equal(r.verifiedProfitCents,null);
 assert.equal(r.status,"PROVISIONAL");
});
test("duplicate evidence counted once; conflicting duplicate fails",()=>{
 const e=entry("1","revenue",1000);
 assert.equal(summarizeFinancialEvidence([e,e],[]).netRevenueCents,1000);
 assert.throws(()=>summarizeFinancialEvidence([e,{...e,cents:999}],[]),/conflicting_duplicate/);
});
test("unknown and missing costs remain explicit",()=>{
 const r=summarizeFinancialEvidence([entry("1","unknown",300)],["missing_supplier_cost"]);
 assert.ok(r.gaps.includes("unclassified_financial_entry"));
 assert.ok(r.gaps.includes("missing_supplier_cost"));
 assert.equal(r.verifiedProfitCents,null);
});
test("exact candidates, digital conflict, multiple and unmatched orders",()=>{
 const receipt=(receipt_id,is_digital)=>({receipt_id,transactions:[{is_digital}]});
 const order=(id,external_id)=>({id,external_id,status:"fulfilled"});
 const r=reconcileOrderCandidates([receipt(1,false),receipt(2,true),receipt(3,false),receipt(4,false)],[order(11,"1"),order(12,"2"),order(13,"3"),order(14,"3"),order(15,"99")]);
 assert.deepEqual(r.candidates.map(c=>c.state),["EXACT_ID_CANDIDATE","DIGITAL_CONFLICT","MULTIPLE_ORDERS_REVIEW"]);
 assert.deepEqual(r.unmatchedPhysicalReceiptIds,["4"]);
 assert.deepEqual(r.unmatchedSupplierIds,["15"]);
 assert.equal(r.status,"PROVISIONAL");
});
test("duplicate supplier order fails",()=>assert.throws(()=>reconcileOrderCandidates([],[{id:1},{id:1}]),/duplicate_supplier_order/));

test("inclusive New York report dates cover the fall DST change and clamp the open day", () => {
 const period = financialPeriod("2026-10-29", "2026-12-14", Date.parse("2026-12-15T12:00:00Z"));
 assert.equal(new Date(period.minCreated * 1000).toISOString(), "2026-10-29T04:00:00.000Z");
 assert.equal(new Date(period.maxCreated * 1000).toISOString(), "2026-12-15T04:59:59.000Z");
 const fall = financialPeriod("2026-11-01", "2026-11-01", Date.parse("2026-12-15T12:00:00Z"));
 assert.equal(fall.maxCreated - fall.minCreated + 1, 25 * 3600);
 const spring = financialPeriod("2026-03-08", "2026-03-08", Date.parse("2026-12-15T12:00:00Z"));
 assert.equal(spring.maxCreated - spring.minCreated + 1, 23 * 3600);
 const incomplete = financialPeriod("2026-10-29", "2026-12-14", Date.parse("2026-12-14T16:00:00Z"));
 assert.equal(incomplete.periodInProgress, true);
 assert.equal(incomplete.maxCreated, Date.parse("2026-12-14T16:00:00Z") / 1000);
 assert.throws(() => financialPeriod("2026-11-31", "2026-12-14"), /invalid_date_range/);
});

test("pagination follows provider count across short pages and marks contradictions", () => {
 assert.deepEqual(pagePosition(0, 25, 7, 10), { count: 10, nextOffset: 7, pagination: "COUNTED" });
 assert.equal(pagePosition(7, 25, 3, 10).nextOffset, null);
 assert.equal(pagePosition(7, 25, 0, 10).pagination, "INCONSISTENT");
 assert.equal(pagePosition(0, 25, 3, undefined).pagination, "UNATTESTED");
 assert.equal(pagePosition(0, 25, 25, "bad").nextOffset, 25);
 assert.equal(pagePosition(0, 25, 3, 2).pagination, "INCONSISTENT");
});

test("currency conversion requires exact, explicit USD evidence", () => {
 assert.equal(etsyUsd({ amount: 12300, divisor: 1000, currency_code: "USD" }), 1230);
 assert.equal(etsyUsd({ amount: 12301, divisor: 1000, currency_code: "USD" }), null);
 assert.equal(etsyUsd({ amount: 1200, divisor: 100, currency_code: "EUR" }), null);
 assert.equal(printfulUsd("19.54"), 1954);
 assert.equal(printfulUsd("19.549"), null);
 assert.equal(printfulUsd("19.54 USD"), null);
});

test("conflicting financial duplicates are omitted and unique evidence survives", () => {
 const evidence = uniqueFinancialRows([{ id: 1, amount: 20 }, { id: 1, amount: 20 },
  { id: 2, amount: 30 }, { id: 2, amount: 40 }, { id: 3, amount: 10 }], "id");
 assert.deepEqual(evidence.records.map(row => row.id), [1, 3]);
 assert.deepEqual(evidence.issues, ["duplicate_record", "conflicting_record_omitted"]);
});

test("paid receipt observations count discounts once and isolate unallocated refunds", () => {
 const usd = amount => ({ amount, divisor: 100, currency_code: "USD" });
 const period = financialPeriod("2026-10-29", "2026-12-14", Date.parse("2026-12-15T12:00:00Z"));
 const receipt = { receipt_id: "1", total_price: usd(2000), discount_amt: usd(200), subtotal: usd(1800),
  total_shipping_cost: usd(400), gift_wrap_price: usd(0), total_tax_cost: usd(50), refunds: [],
  transactions: [{ listing_id: "50", is_digital: true }, { listing_id: "60", is_digital: false }] };
 const payment = { receipt_id: "1", status: "settled", updated_timestamp: period.minCreated, adjusted_fees: usd(100) };
 const result = receiptObservations(receipt, [payment], period);
 assert.equal(result.fulfillment, "mixed");
 assert.equal(result.listingId, null);
 assert.equal(result.netRevenueCents, 2200);
 assert.equal(result.processingFeeCents, 100);
 const refunded = receiptObservations({ ...receipt, refunds: [{ created_timestamp: period.minCreated, amount: usd(100), status: "succeeded" }] }, [payment], period);
 assert.equal(refunded.netRevenueCents, null);
 assert.equal(refunded.observedBuyerRefundCents, 100);
 assert.equal(receiptObservations(receipt, [{ ...payment, updated_timestamp: period.maxCreated + 1 }], period).processingFeeCents, null);
});

test("supplier tax and shipping observations incorporate only fulfilled USD orders", () => {
 const costs = { currency: "USD", subtotal: "10.00", discount: "2", shipping: "5", tax: "1", vat: "0",
  digitization: "2", additional_fee: "0", fulfillment_fee: "0", retail_delivery_fee: "0", total: "16.00" };
 const fulfilled = supplierObservations({ id: 5, status: "fulfilled", costs });
 assert.equal(fulfilled.totalCents, 1600);
 assert.equal(fulfilled.shippingCents, 500);
 assert.equal(fulfilled.agreesWithTotal, true);
 assert.equal(supplierObservations({ id: 6, status: "canceled", costs }).totalCents, null);
 assert.equal(supplierObservations({ id: 7, status: "fulfilled", costs: { ...costs, currency: "EUR" } }).totalCents, null);
});

test("unclassified ledger evidence preserves debits, credits and currency without expense guesses", () => {
 const ledger = summarizeLedger([
  { ledger_type: "new_fee", currency: "USD", amount: -500 },
  { ledger_type: "new_fee", currency: "USD", amount: 100 },
  { ledger_type: "new_fee", currency: "EUR", amount: -600 },
 ]);
 assert.deepEqual(ledger.groups.map(group => [group.currency, group.debitsRaw, group.creditsRaw]),
  [["USD", 500, 100], ["EUR", 600, 0]]);
});

test("expense credits offset their own fees and subscription preference includes net cost", () => {
 const entries = [entry("1", "revenue", 10000), entry("2", "etsy_ads", 1500),
  entry("3", "etsy_ads_credit", 600), entry("4", "offsite_ads", 1200), entry("5", "offsite_ads_credit", 200),
  entry("6", "etsy_fee", 400), entry("7", "etsy_fee_credit", 100), entry("8", "subscription", 1000),
  entry("9", "subscription_credit", 100)];
 const excluded = summarizeFinancialEvidence(entries, []);
 assert.equal(excluded.observedContributionCents, 7800);
 assert.equal(excluded.excludedSubscriptionCents, 900);
 const included = summarizeFinancialEvidence(entries, [], false);
 assert.equal(included.observedContributionCents, 6900);
 assert.equal(included.excludedSubscriptionCents, 0);
 assert.equal(included.verifiedProfitCents, null);
});
