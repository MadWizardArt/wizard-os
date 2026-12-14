// Inputs are normalized, nonnegative USD cents. Credits use an explicit
// category so they reverse the corresponding expense instead of increasing sales.
import { checkedCents } from "./financial-evidence.ts";

const categories = [
  "revenue", "refund", "etsy_fee", "etsy_fee_credit", "etsy_ads", "etsy_ads_credit",
  "offsite_ads", "offsite_ads_credit", "supplier_cost", "supplier_credit",
  "other_expense", "other_expense_credit", "subscription", "subscription_credit",
  "transfer", "customer_tax", "unknown",
] as const;

export type Category = typeof categories[number];
export type Entry = { source: "etsy" | "printful" | "statement"; id: string; category: Category; cents: number; currency: "USD" };

export function summarizeFinancialEvidence(entries: readonly Entry[], gaps: readonly string[], excludeSubscriptions = true) {
  const totals = Object.fromEntries(categories.map(category => [category, 0])) as Record<Category, number>;
  const seen = new Map<string, string>();
  const issues = new Set(gaps);
  for (const entry of entries) {
    if (!entry.id || !["etsy", "printful", "statement"].includes(entry.source) || entry.currency !== "USD" ||
        !categories.includes(entry.category) || !Number.isSafeInteger(entry.cents) || entry.cents < 0) {
      throw Error("finance_invalid_normalized_entry");
    }
    const key = entry.source + ":" + entry.id;
    const signature = JSON.stringify([entry.category, entry.cents, entry.currency]);
    const previous = seen.get(key);
    if (previous) {
      if (previous !== signature) throw Error("finance_conflicting_duplicate");
      continue;
    }
    seen.set(key, signature);
    totals[entry.category] = checkedCents(totals[entry.category], entry.cents);
    if (entry.category === "unknown") issues.add("unclassified_financial_entry");
  }

  const netRevenue = checkedCents(totals.revenue, -totals.refund);
  const netSubscription = checkedCents(totals.subscription, -totals.subscription_credit);
  const expenses = checkedCents(
    totals.etsy_fee, -totals.etsy_fee_credit, totals.etsy_ads, -totals.etsy_ads_credit,
    totals.offsite_ads, -totals.offsite_ads_credit, totals.supplier_cost, -totals.supplier_credit,
    totals.other_expense, -totals.other_expense_credit, excludeSubscriptions ? 0 : netSubscription,
  );
  // Arithmetic alone cannot attest whether all providers reported all expenses.
  issues.add("provider_coverage_not_attested");
  return {
    currency: "USD", totals, netRevenueCents: netRevenue, netExpenseCents: expenses,
    observedContributionCents: checkedCents(netRevenue, -expenses),
    excludedSubscriptionCents: excludeSubscriptions ? netSubscription : 0,
    verifiedProfitCents: null, status: "PROVISIONAL" as const, gaps: [...issues], uniqueEntries: seen.size,
  };
}
