export const MAX_EXPENSE_AMOUNT = 2_147_483_647;

export type ExpenseFormValidationInput = {
  expenseDate: string;
  title: string;
  amount: string;
  note: string;
};

function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}

export function validateExpenseForm(values: ExpenseFormValidationInput): string | null {
  if (!isValidDate(values.expenseDate)) return "請選擇有效支出日期";
  if (!values.title.trim()) return "請輸入支出項目";

  const amount = Number(values.amount);
  if (!Number.isSafeInteger(amount) || amount < 1 || amount > MAX_EXPENSE_AMOUNT) {
    return `金額請輸入 1 至 ${MAX_EXPENSE_AMOUNT.toLocaleString("zh-TW")} 的整數`;
  }
  if (values.note.trim().length > 1000) return "備註最多 1000 個字";

  return null;
}
