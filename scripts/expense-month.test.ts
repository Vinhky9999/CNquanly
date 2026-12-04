// Run with: npm run test:expense-month
// Checks the accounting month of "Chi phí hằng tháng": validation rules and the month helpers.

import { cashAdjustmentSchema, cashEntryEditManualSchema } from "../src/lib/validations/cash-ledger";
import { expenseAnchor, expenseMonthProblem, isMonthlyExpense, monthLabelOf, monthStartVN, recentMonthKeys, vnMonthKey } from "../src/lib/expense-month";

let failures = 0;
const check = (name: string, ok: boolean, extra?: unknown) => {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : "  -> " + JSON.stringify(extra)}`);
};

const now = new Date();
const thisMonth = vnMonthKey(now);
const form = (o: Record<string, string>) => ({ description: "Thuê kho", ...o });

// positive amounts keep the old behaviour and never carry a month
const pos = cashAdjustmentSchema.safeParse(form({ amount: "500000", countsAsProfit: "on", expenseMonth: "2026-01" }));
check("positive + tick: accepted, month dropped", pos.success && pos.data.countsAsProfit && pos.data.expenseMonth === null, pos);
const plain = cashAdjustmentSchema.safeParse(form({ amount: "-100000" }));
check("negative without the tick: accepted, no month", plain.success && plain.data.expenseMonth === null && !plain.data.countsAsProfit, plain);
const stale = cashAdjustmentSchema.safeParse(form({ amount: "-100000", expenseMonth: thisMonth }));
check("negative without the tick: a leftover month is dropped", stale.success && stale.data.expenseMonth === null, stale);

// monthly expense: the month is required and checked
const noMonth = cashAdjustmentSchema.safeParse(form({ amount: "-100000", countsAsProfit: "on" }));
check("monthly expense without a month is refused", !noMonth.success && noMonth.error.issues[0].message.includes("chọn tháng"), noMonth);
const blank = cashAdjustmentSchema.safeParse(form({ amount: "-100000", countsAsProfit: "on", expenseMonth: "  " }));
check("blank month is refused", !blank.success, blank);
const bad = cashAdjustmentSchema.safeParse(form({ amount: "-100000", countsAsProfit: "on", expenseMonth: "2026-13" }));
check("invalid month is refused", !bad.success && bad.error.issues[0].message.includes("không hợp lệ"), bad);
const future = cashAdjustmentSchema.safeParse(form({ amount: "-100000", countsAsProfit: "on", expenseMonth: "2099-01" }));
check("future month is refused", !future.success && future.error.issues[0].message.includes("chưa tới"), future);
const okCur = cashAdjustmentSchema.safeParse(form({ amount: "-100000", countsAsProfit: "on", expenseMonth: thisMonth }));
check("current month accepted", okCur.success && okCur.data.expenseMonth === thisMonth, okCur);
const okPast = cashAdjustmentSchema.safeParse(form({ amount: "-100000", countsAsProfit: "on", expenseMonth: recentMonthKeys(12)[5] }));
check("an earlier month accepted", okPast.success && okPast.data.expenseMonth === recentMonthKeys(12)[5], okPast);
check("zero amount still refused", !cashAdjustmentSchema.safeParse(form({ amount: "0" })).success);

// editing uses the same rules, and flipping the sign clears the month
const edit = cashEntryEditManualSchema.safeParse(form({ amount: "250000", countsAsProfit: "on", expenseMonth: thisMonth }));
check("edit to positive clears the month", edit.success && edit.data.expenseMonth === null, edit);
check("edit monthly expense without month refused", !cashEntryEditManualSchema.safeParse(form({ amount: "-5", countsAsProfit: "on" })).success);

// helpers
const keys = recentMonthKeys(12);
check("12 choices, newest first, current month first", keys.length === 12 && keys[0] === thisMonth && keys[0] > keys[11], keys);
check("recent months cross a year boundary", JSON.stringify(recentMonthKeys(3, new Date("2026-01-15T00:00:00Z"))) === '["2026-01","2025-12","2025-11"]');
check("month label", monthLabelOf("2026-11") === "Tháng 11/2026");
check("month starts at midnight Vietnam time", monthStartVN("2026-11").toISOString() === "2026-10-31T17:00:00.000Z");
check("vnMonthKey uses Vietnam time (00:30 on the 1st is already the new month)", vnMonthKey(new Date("2026-10-31T17:30:00Z")) === "2026-11");
check("problem text for an empty month", expenseMonthProblem(null) !== null && expenseMonthProblem(thisMonth) === null);
check("only a negative ticked adjustment is a monthly expense", isMonthlyExpense({ countsAsProfit: true, amount: -1 }) && !isMonthlyExpense({ countsAsProfit: true, amount: 1 }) && !isMonthlyExpense({ countsAsProfit: false, amount: -1 }));
const created = new Date("2026-12-03T10:00:00Z");
check("anchor: assigned month wins, old entries use their entry date", expenseAnchor({ expenseMonth: "2026-10", createdAt: created }).getTime() === monthStartVN("2026-10").getTime() && expenseAnchor({ expenseMonth: null, createdAt: created }).getTime() === created.getTime());

console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) FAILED.`);
process.exit(failures === 0 ? 0 : 1);
