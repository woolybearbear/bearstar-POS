import { describe, expect, it } from "vitest";
import { getExpenseMonthBounds } from "./expense-utils";

describe("expense month bounds", () => {
  it("returns the correct inclusive date range for leap and common years", () => {
    expect(getExpenseMonthBounds("2024-02")).toEqual({ startDate: "2024-02-01", endDate: "2024-02-29" });
    expect(getExpenseMonthBounds("1900-02")).toEqual({ startDate: "1900-02-01", endDate: "1900-02-28" });
    expect(getExpenseMonthBounds("2000-02")).toEqual({ startDate: "2000-02-01", endDate: "2000-02-29" });
    expect(getExpenseMonthBounds("2026-04")).toEqual({ startDate: "2026-04-01", endDate: "2026-04-30" });
  });

  it("rejects an invalid month before constructing boundaries", () => {
    expect(getExpenseMonthBounds("2026-13")).toBeNull();
  });
});
