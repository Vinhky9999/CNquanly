import type { PageListing } from "@/lib/ebay/page";

/** What to send to a card for a page that was read: only what the page really said, never an empty value. */
export function buildPageUpdate(l: Pick<PageListing, "ended" | "currentPrice" | "currency" | "bidCount" | "endsAt" | "seller">): Record<string, unknown> {
  const body: Record<string, unknown> = { pageSync: true, listingStatus: l.ended ? "ENDED" : "ACTIVE" };
  // A price without a known currency is not applied: a bare "$" could be dollars of any country.
  if (l.currentPrice !== null && l.currency) {
    body.currentPrice = l.currentPrice;
    body.currency = l.currency;
  }
  if (l.bidCount !== null) body.bidCount = l.bidCount;
  if (l.endsAt) body.endsAt = l.endsAt;
  if (l.seller) body.seller = l.seller;
  return body;
}

export interface CardLiveFields {
  listingStatus: string;
  currency: string;
  currentPrice: number | null;
  bidCount: number | null;
  endsAt: string | null;
  seller: string | null;
  /** An End price the system set by itself, not yet confirmed. */
  endPriceAuto?: boolean;
  endPrice?: number | null;
}

/** true when applying `body` would change something on the card, so an unchanged page does not rewrite it every minute. */
export function pageUpdateChangesCard(card: CardLiveFields, body: Record<string, unknown>): boolean {
  if (body.listingStatus !== undefined && body.listingStatus !== card.listingStatus) return true;
  if (body.endPrice !== undefined && (card.endPriceAuto || Number(body.endPrice) !== card.endPrice)) return true;
  if (body.currentPrice !== undefined && (Number(body.currentPrice) !== card.currentPrice || body.currency !== card.currency)) return true;
  if (body.bidCount !== undefined && body.bidCount !== card.bidCount) return true;
  if (body.endsAt !== undefined && (!card.endsAt || new Date(String(body.endsAt)).getTime() !== new Date(card.endsAt).getTime())) return true;
  if (body.seller !== undefined && body.seller !== card.seller) return true;
  return false;
}

/**
 * An ended auction page that shows the winning bid in USD: the real result, taken from eBay's own page. Returns the update that records
 * the card as sold at that price (confirmed, not an automatic guess), or null when the page does not give a usable winning bid.
 */
export function buildEndedResult(
  l: Pick<PageListing, "ended" | "currency" | "bidCount" | "endsAt" | "seller">,
  winningBid: number | null
): Record<string, unknown> | null {
  if (!l.ended || winningBid === null || !(winningBid > 0) || l.currency !== "USD" || l.bidCount === 0) return null;
  const body: Record<string, unknown> = { pageSync: true, listingStatus: "SOLD", endPrice: winningBid, currentPrice: winningBid, currency: "USD" };
  if (l.bidCount !== null) body.bidCount = l.bidCount;
  if (l.endsAt) body.endsAt = l.endsAt;
  if (l.seller) body.seller = l.seller;
  return body;
}
