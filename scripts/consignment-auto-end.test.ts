// Run with: npm run test:consignment-auto-end
// An auction that has ended gets its End price set automatically (to be confirmed by the owner): how that card is treated in the
// finance figures, and when a page's winning bid replaces it.

import { Prisma } from "@prisma/client";

import { computeItemFinance } from "../src/lib/consignment/service";
import { buildEndedResult, pageUpdateChangesCard } from "../src/lib/consignment/page-update";
import type { FeeScheduleDTO } from "../src/lib/consignment/types";

let failures = 0;
const check = (name: string, ok: boolean, extra?: unknown) => {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : "  -> " + JSON.stringify(extra)}`);
};
const D = (n: number) => new Prisma.Decimal(n);

const schedule: FeeScheduleDTO = {
  id: "s1", name: "Test 10%", effectiveFrom: "2020-01-01T00:00:00.000Z", mode: "FLAT_BY_BAND", serviceRate: 5, minimumFee: null, note: null,
  tiers: [{ from: 0, to: null, percent: 10, fixed: 0 }], createdAt: "2020-01-01T00:00:00.000Z", usedBy: 0,
};
const base = { listingStatus: "SOLD" as const, currency: "USD", currentPrice: D(1000), endPrice: D(1000), endPriceAuto: false, endsAt: new Date("2026-11-01"), createdAt: new Date("2026-10-01"), feeScheduleId: null, payments: [] as { amount: Prisma.Decimal }[] };

const confirmed = computeItemFinance(base, [schedule]);
check("confirmed End price: final figures, payout $850, remaining $850", confirmed.basis === "FINAL" && confirmed.fees?.customerPayout === 850 && confirmed.remaining === 850, confirmed);

const auto = computeItemFinance({ ...base, endPriceAuto: true }, [schedule]);
check("automatic End price: only provisional figures (same $850), nothing payable yet", auto.basis === "CURRENT" && auto.fees?.customerPayout === 850 && auto.remaining === null, auto);

const autoUsesEndPrice = computeItemFinance({ ...base, endPriceAuto: true, currentPrice: D(900), endPrice: D(1000) }, [schedule]);
check("automatic End price: the provisional figures use the End price that was set", autoUsesEndPrice.basisPrice === 1000, autoUsesEndPrice);

const noSchedule = computeItemFinance({ ...base, endPriceAuto: true }, []);
check("automatic End price without a fee schedule: says so, no numbers", noSchedule.fees === null && noSchedule.problem !== null);

const paid = computeItemFinance({ ...base, payments: [{ amount: D(300) }] }, [schedule]);
check("confirmed with a payment: remaining $550", paid.remaining === 550, paid);

// A winning bid on an ended page
const ended = { ended: true, currency: "USD", bidCount: 12, endsAt: "2026-11-14T23:21:04.000Z", seller: "pokevault" };
const result = buildEndedResult(ended, 1500);
check("ended page with a USD winning bid -> sold at that price (replaces the automatic one)", result?.listingStatus === "SOLD" && result.endPrice === 1500 && result.currentPrice === 1500 && result.pageSync === true && result.bidCount === 12, result);
check("no result when: not ended, no winning bid, zero bids, or not USD", buildEndedResult({ ...ended, ended: false }, 1500) === null && buildEndedResult(ended, null) === null && buildEndedResult({ ...ended, bidCount: 0 }, 1500) === null && buildEndedResult({ ...ended, currency: "GBP" }, 1500) === null && buildEndedResult(ended, 0) === null);

const card = { listingStatus: "SOLD", currency: "USD", currentPrice: 1000, bidCount: 12, endsAt: "2026-11-14T23:21:04.000Z", seller: "pokevault", endPrice: 1000, endPriceAuto: true };
check("the page's price is applied over an automatic End price even when it is the same figure (it confirms it)", pageUpdateChangesCard(card, result!) === true);
check("a confirmed End price equal to the page is left alone", pageUpdateChangesCard({ ...card, endPriceAuto: false, currentPrice: 1500, endPrice: 1500 }, result!) === false);

console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) FAILED.`);
process.exit(failures === 0 ? 0 : 1);
