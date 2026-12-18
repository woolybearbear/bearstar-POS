import { expenseCategoryLabels, type ExpenseCategory } from "../../shared/expense-categories";

export { expenseCategories, expenseCategoryLabels, type ExpenseCategory } from "../../shared/expense-categories";

export function isValidExpenseDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}

export function isValidExpenseMonth(value: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export function getExpenseMonthBounds(value: string): { startDate: string; endDate: string } | null {
  if (!isValidExpenseMonth(value)) return null;
  const [year, monthNumber] = value.split("-").map(Number);
  const lastDay = new Date(0);
  lastDay.setUTCFullYear(year, monthNumber, 0);
  return {
    startDate: `${value}-01`,
    endDate: `${value}-${String(lastDay.getUTCDate()).padStart(2, "0")}`,
  };
}

export type ExpenseSummaryRow = { category: ExpenseCategory; amount: number };
export function summarizeExpenses(rows: readonly ExpenseSummaryRow[]) {
  const totals = new Map<ExpenseCategory, number>();
  let total = 0;

  for (const row of rows) {
    total += row.amount;
    totals.set(row.category, (totals.get(row.category) ?? 0) + row.amount);
  }

  return {
    total,
    count: rows.length,
    byCategory: [...totals.entries()]
      .map(([category, amount]) => ({ category, label: expenseCategoryLabels[category], amount }))
      .sort((left, right) => right.amount - left.amount || left.label.localeCompare(right.label, "zh-TW")),
  };
}
