import { prisma } from "@/lib/prisma";
import { expenseAnchor, vnMonthKey } from "@/lib/expense-month";

/**
 * Total of the monthly expenses (a positive number) that count in [start, end): an expense counts in the month it was
 * assigned to; an older one without an assigned month counts when it was entered. A null bound is open.
 * Reports subtract this from profit, so an expense is charged once, to its own month.
 */
export async function sumMonthlyExpenses(start: Date | null, end: Date | null): Promise<number> {
  const rows = await prisma.cashLedgerEntry.findMany({
    where: {
      countsAsProfit: true,
      amount: { lt: 0 },
      OR: [
        { expenseMonth: null, createdAt: { ...(start ? { gte: start } : {}), ...(end ? { lt: end } : {}) } },
        { expenseMonth: { not: null, ...(start ? { gte: vnMonthKey(start) } : {}), ...(end ? { lte: vnMonthKey(new Date(end.getTime() - 1)) } : {}) } },
      ],
    },
    select: { amount: true, createdAt: true, expenseMonth: true },
  });
  return rows
    .filter((r) => {
      const at = expenseAnchor(r).getTime();
      return (!start || at >= start.getTime()) && (!end || at < end.getTime());
    })
    .reduce((sum, r) => sum + Math.abs(Number(r.amount)), 0);
}
