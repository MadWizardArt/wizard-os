// Deterministic USD financial arithmetic. Inputs must already be normalized
// and reconciled against provider evidence. Never classify arbitrary debits
// as expenses or treat a missing charge as zero.
export type Category = "revenue"|"refund"|"etsy_fee"|"etsy_ads"|"offsite_ads"|"supplier_cost"|"supplier_credit"|"other_expense"|"subscription"|"transfer"|"customer_tax"|"unknown";
export type Entry = {source:"etsy"|"printful"|"statement"; id:string; category:Category; cents:number; currency:"USD"};
const categories = ["revenue","refund","etsy_fee","etsy_ads","offsite_ads","supplier_cost","supplier_credit","other_expense","subscription","transfer","customer_tax","unknown"] as const;
export function summarizeFinancialEvidence(entries: readonly Entry[], gaps: readonly string[]) {
  const totals = Object.fromEntries(categories.map(c=>[c,0])) as Record<Category,number>;
  const seen = new Map<string,string>();
  const issues = new Set(gaps);
  for (const e of entries) {
    if (!e.id || !["etsy","printful","statement"].includes(e.source) || e.currency!=="USD" || !categories.includes(e.category) || !Number.isSafeInteger(e.cents) || e.cents<0) throw Error("finance_invalid_normalized_entry");
    const key=e.source+":"+e.id;
    const signature=JSON.stringify([e.category,e.cents,e.currency]);
    if (seen.has(key)) {
      if(seen.get(key)!==signature) throw Error("finance_conflicting_duplicate");
      continue;
    }
    seen.set(key,signature);
    totals[e.category]+=e.cents;
    if(!Number.isSafeInteger(totals[e.category])) throw Error("finance_amount_overflow");
    if(e.category==="unknown") issues.add("unclassified_financial_entry");
  }
  const netRevenue=totals.revenue-totals.refund;
  const expenses=totals.etsy_fee+totals.etsy_ads+totals.offsite_ads+totals.supplier_cost+totals.other_expense-totals.supplier_credit;
  const observed=netRevenue-expenses;
  if(![netRevenue,expenses,observed].every(Number.isSafeInteger)) throw Error("finance_amount_overflow");
  return {currency:"USD",totals,netRevenueCents:netRevenue,netExpenseCents:expenses,observedContributionCents:observed,
    // This kernel cannot attest source completeness. No definitive profit until a separate trusted reconciliation verifies coverage.
    verifiedProfitCents:null, status:"PROVISIONAL" as const, gaps:[...issues,"provider_coverage_not_attested"],uniqueEntries:seen.size};
}
