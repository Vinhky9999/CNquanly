import { prisma } from "@/lib/prisma";

let lastRun = 0;

/**
 * When an auction has passed its end time, the End price is set by the system from the last price that was tracked, so the owner
 * does not have to type it: the card is marked sold with `endPriceAuto = true`. This is NOT a confirmed result (the last tracked
 * price can be older than the final bid, the reserve may not have been met, the buyer may not pay), so such a card still waits for
 * the owner's confirmation: it is left out of the totals and no payment can be recorded until he confirms or corrects the price.
 *
 * Only cards that can honestly be treated as sold are touched: a known last price in USD (the fee schedule is in USD) and at
 * least one bid. Nothing is guessed for a card without bids or without a price. Runs whenever the cards are read, at most
 * every 20 seconds per server process, and also from the refresh / cron routes.
 */
export async function finalizeEndedItems(now = new Date(), force = false): Promise<number> {
  if (!force && now.getTime() - lastRun < 20_000) return 0;
  lastRun = now.getTime();
  // The columns are "timestamp without time zone" holding UTC: compare against the same instant expressed in UTC, whatever the
  // database session's time zone is.
  const at = now.toISOString();
  return prisma.$executeRaw`
    UPDATE "ConsignmentItem"
    SET "listingStatus" = 'SOLD', "endPrice" = "currentPrice", "endPriceAuto" = true, "fetchError" = NULL, "updatedAt" = (${at}::timestamptz AT TIME ZONE 'UTC')
    WHERE "listingStatus" IN ('ACTIVE', 'ENDED')
      AND "endsAt" IS NOT NULL AND "endsAt" < (${at}::timestamptz AT TIME ZONE 'UTC')
      AND "currentPrice" IS NOT NULL AND "currentPrice" > 0
      AND "currency" = 'USD'
      AND COALESCE("bidCount", 0) > 0`;
}
