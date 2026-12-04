import { z } from "zod";

import { expenseMonthProblem } from "@/lib/expense-month";

// A checkbox arrives as "on" in FormData. `countsAsProfit` means "this adjustment moves the profit": a positive amount
// is added to it ("Tính khoản này vào lãi"), a negative one is subtracted ("Chi phí hằng tháng").
const checkbox = z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean()).default(false);

// The accounting month only exists for a monthly expense (negative amount + "Chi phí hằng tháng" ticked): it is then
// required and checked, and for any other adjustment it is dropped, so a stale month never stays on a changed entry.
const expenseMonthField = z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), z.string().optional());

type WithMonth = { amount: number; countsAsProfit: boolean; expenseMonth?: string };

const withExpenseMonth = <O extends WithMonth>(schema: z.ZodType<O, z.ZodTypeDef, unknown>) =>
  schema
    .superRefine((v, ctx) => {
      if (v.countsAsProfit && v.amount < 0) {
        const problem = expenseMonthProblem(v.expenseMonth);
        if (problem) ctx.addIssue({ code: z.ZodIssueCode.custom, message: problem, path: ["expenseMonth"] });
      }
    })
    .transform((v) => ({ ...v, expenseMonth: v.countsAsProfit && v.amount < 0 ? (v.expenseMonth as string) : null }));

export const cashAdjustmentSchema = withExpenseMonth(
  z.object({
    amount: z.coerce.number().refine((v) => v !== 0, "Số tiền không được bằng 0"),
    description: z.string().min(1, "Vui lòng nhập lý do điều chỉnh"),
    countsAsProfit: checkbox,
    expenseMonth: expenseMonthField,
  })
);

export type CashAdjustmentInput = z.infer<typeof cashAdjustmentSchema>;

// Editing a manual adjustment: both amount and description are free to change.
export const cashEntryEditManualSchema = withExpenseMonth(
  z.object({
    amount: z.coerce.number().refine((v) => v !== 0, "Số tiền không được bằng 0"),
    description: z.string().min(1, "Vui lòng nhập mô tả"),
    countsAsProfit: checkbox,
    expenseMonth: expenseMonthField,
  })
);

export type CashEntryEditManualInput = z.infer<typeof cashEntryEditManualSchema>;

// Editing an auto-generated (sale/purchase) entry: only the description is
// safe to change — the amount is derived from the linked order.
export const cashEntryEditDescriptionSchema = z.object({
  description: z.string().min(1, "Vui lòng nhập mô tả"),
});

export type CashEntryEditDescriptionInput = z.infer<typeof cashEntryEditDescriptionSchema>;
