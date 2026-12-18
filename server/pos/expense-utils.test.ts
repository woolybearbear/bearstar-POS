import { describe, expect, it } from "vitest";
import { isValidExpenseDate, isValidExpenseMonth, summarizeExpenses } from "./expense-utils";

describe("manual monthly expenses", () => {
  it("accepts real calendar dates and valid months only", () => {
    expect(isValidExpenseDate("2026-12-31")).toBe(true);
    expect(isValidExpenseDate("2026-02-29")).toBe(false);
    expect(isValidExpenseDate("2026-2-01")).toBe(false);
    expect(isValidExpenseMonth("2026-12")).toBe(true);
    expect(isValidExpenseMonth("2026-13")).toBe(false);
    expect(isValidExpenseMonth("1999-12")).toBe(true);
  });

  it("totals only manually recorded expenses and groups them by category", () => {
    const summary = summarizeExpenses([
      { category: "rent", amount: 12000 },
      { category: "utilities", amount: 2300 },
      { category: "rent", amount: 1000 },
      { category: "inventory", amount: 4500 },
    ]);

    expect(summary).toEqual({
      total: 19800,
      count: 4,
      byCategory: [
        { category: "rent", label: "租金", amount: 13000 },
        { category: "inventory", label: "進貨（手動記錄）", amount: 4500 },
        { category: "utilities", label: "水電網路", amount: 2300 },
      ],
    });
  });

  it("returns a zero total for a month with no entries", () => {
    expect(summarizeExpenses([])).toEqual({ total: 0, count: 0, byCategory: [] });
  });
});
