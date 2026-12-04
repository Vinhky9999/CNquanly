// "Chi phí hằng tháng": a negative cash adjustment ticked as a monthly expense is charged to an accounting month that the
// owner picks ("YYYY-MM"), not to the month the money left. Pure helpers (no database) shared by the forms, the validation
// and the reports.

const VN_OFFSET_MS = 7 * 3600 * 1000;

export const EXPENSE_MONTH_RE = /^(20\d{2})-(0[1-9]|1[0-2])$/;

/** A manual adjustment that is a monthly expense: negative amount, ticked "Chi phí hằng tháng". */
export const isMonthlyExpense = (e: { countsAsProfit: boolean; amount: unknown }): boolean => e.countsAsProfit && Number(e.amount) < 0;

/** "YYYY-MM" of a moment in Vietnam time. */
export function vnMonthKey(d: Date): string {
  const v = new Date(d.getTime() + VN_OFFSET_MS);
  return `${v.getUTCFullYear()}-${String(v.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** The instant a Vietnam-time month begins. */
export function monthStartVN(key: string): Date {
  const [y, m] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1) - VN_OFFSET_MS);
}

/** "Tháng 11/2026" */
export function monthLabelOf(key: string): string {
  const [y, m] = key.split("-");
  return `Tháng ${Number(m)}/${y}`;
}

/** "YYYY-MM" keys from `count - 1` months ago up to the current month, newest first (the choices offered in the forms). */
export function recentMonthKeys(count = 12, now = new Date()): string[] {
  const [y, m] = vnMonthKey(now).split("-").map(Number);
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  });
}

/** Why a chosen month cannot be used, or null when it is fine. */
export function expenseMonthProblem(value: string | null | undefined, now = new Date()): string | null {
  if (!value) return "Vui lòng chọn tháng hạch toán cho chi phí hằng tháng";
  if (!EXPENSE_MONTH_RE.test(value)) return "Tháng hạch toán không hợp lệ";
  if (value > vnMonthKey(now)) return "Không thể hạch toán chi phí vào tháng chưa tới";
  return null;
}

/** The moment an expense counts from in a report: the start of its accounting month, or when it was entered (older entries). */
export function expenseAnchor(e: { expenseMonth: string | null; createdAt: Date }): Date {
  return e.expenseMonth ? monthStartVN(e.expenseMonth) : e.createdAt;
}
