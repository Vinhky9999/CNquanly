-- AlterTable
-- Accounting month ("YYYY-MM") of a monthly-expense adjustment. Nullable: existing rows keep their old meaning (month of createdAt).
ALTER TABLE "CashLedgerEntry" ADD COLUMN "expenseMonth" TEXT;

-- CreateIndex
CREATE INDEX "CashLedgerEntry_expenseMonth_idx" ON "CashLedgerEntry"("expenseMonth");
