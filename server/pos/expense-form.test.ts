import { describe, expect, it } from "vitest";
import { MAX_EXPENSE_AMOUNT, validateExpenseForm } from "../../client/src/lib/expense-form";

const validInput = {
  expenseDate: "2026-12-13",
  title: "十二月店租",
  amount: "12000",
  note: "",
};

describe("expense form validation", () => {
  it("accepts a valid expense", () => {
    expect(validateExpenseForm(validInput)).toBeNull();
  });

  it("rejects missing or impossible dates and blank titles", () => {
    expect(validateExpenseForm({ ...validInput, expenseDate: "" })).toContain("日期");
    expect(validateExpenseForm({ ...validInput, expenseDate: "2026-02-29" })).toContain("日期");
    expect(validateExpenseForm({ ...validInput, title: "   " })).toContain("項目");
  });

  it("accepts only positive whole-number amounts within the database integer range", () => {
    expect(validateExpenseForm({ ...validInput, amount: "1" })).toBeNull();
    expect(validateExpenseForm({ ...validInput, amount: String(MAX_EXPENSE_AMOUNT) })).toBeNull();
    for (const amount of ["", "0", "-1", "1.5", "2147483648", "not-a-number"]) {
      expect(validateExpenseForm({ ...validInput, amount })).not.toBeNull();
    }
  });

  it("rejects notes longer than the server limit", () => {
    expect(validateExpenseForm({ ...validInput, note: "a".repeat(1000) })).toBeNull();
    expect(validateExpenseForm({ ...validInput, note: "a".repeat(1001) })).toContain("備註");
  });
});
