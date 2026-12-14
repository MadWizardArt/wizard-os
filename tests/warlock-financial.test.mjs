import test from "node:test";
import assert from "node:assert/strict";
import { summarizeFinancialEvidence } from "../lib/warlock-commerce/financial-summary.ts";
import { reconcileOrderCandidates } from "../lib/warlock-commerce/financial-reconciliation.ts";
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
