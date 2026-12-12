import type { Campaign, Painting } from "./campaign-types";
import { activeCampaignStatuses } from "./campaign-rules.ts";

/** Only suggest a single explicitly linked, active, in-window campaign. */
export function suggestArtworkCampaign(campaigns: Campaign[], projectId: string, day: string) {
  const matches = campaigns.filter(c => activeCampaignStatuses.some(s => s === c.status)
    && c.startDate <= day && c.endDate >= day && c.artwork.some(a => a.projectId === projectId));
  return matches.length === 1 ? matches[0] : undefined;
}
export function discountedPrice(price: number | null, discount: number) {
  return price == null ? null : Math.round(price * (100 - discount) / 100);
}
export function campaignPotential(c: Campaign) {
  const available = c.artwork.filter(a => a.painting.availability === "Available");
  const values = available.map(a => a.salePriceCents ?? a.painting.regularPriceCents);
  const potential = values.reduce<number>((sum, price) => sum + (price ?? 0), 0);
  return { potential, unpriced: values.filter(v => v == null).length,
    gap: Math.max(0, c.targetCents - c.bookedCents - potential) };
}
export function matchesArtwork(p: Painting, query: string) {
  return [p.project.title, p.medium, p.dimensions, p.framing].join(" ").toLowerCase().includes(query.trim().toLowerCase());
}
