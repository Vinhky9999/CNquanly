"use client";

import { CalendarDays } from "lucide-react";

import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { monthLabelOf, recentMonthKeys } from "@/lib/expense-month";

// "Tháng hạch toán" of a monthly expense: the month whose profit the amount is subtracted from. It is chosen on purpose
// (no month is pre-selected for a new expense) and the choices cover the months the Tổng quan report shows.
export function ExpenseMonthField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const options = recentMonthKeys(12);
  // An older entry may carry a month outside the list: it stays selectable so editing it does not lose it.
  if (value && !options.includes(value)) options.push(value);

  return (
    <div className="space-y-2">
      <Label htmlFor="expenseMonthSelect" className="flex items-center gap-1.5">
        <CalendarDays className="h-3.5 w-3.5" />
        Tháng hạch toán chi phí
      </Label>
      <input type="hidden" name="expenseMonth" value={value} />
      <Select value={value || undefined} onValueChange={onChange}>
        <SelectTrigger id="expenseMonthSelect" aria-label="Chọn tháng hạch toán" aria-required="true">
          <SelectValue placeholder="Chọn tháng cần ghi nhận chi phí" />
        </SelectTrigger>
        <SelectContent>
          {options.map((key) => (
            <SelectItem key={key} value={key}>
              {monthLabelOf(key)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="text-xs text-muted-foreground">
        {value
          ? `Chi phí được trừ vào lợi nhuận ${monthLabelOf(value).toLowerCase()} (cột Chi phí trong Tổng quan), không phải tháng nhập giao dịch.`
          : "Bắt buộc chọn tháng trước khi ghi nhận. Có thể chọn tháng đã qua, không nhất thiết là tháng hiện tại."}
      </p>
    </div>
  );
}
