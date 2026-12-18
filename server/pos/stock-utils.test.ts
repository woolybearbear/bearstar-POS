import { describe, expect, it } from "vitest";
import { stockAdjustmentFromEdit } from "./stock-utils";

describe("stockAdjustmentFromEdit", () => {
  it("records a positive delta when stock increases", () => {
    expect(stockAdjustmentFromEdit(4, 9)).toEqual({ quantity: 5, beforeStock: 4, afterStock: 9 });
  });

  it("records a negative delta when stock decreases", () => {
    expect(stockAdjustmentFromEdit(9, 3)).toEqual({ quantity: -6, beforeStock: 9, afterStock: 3 });
  });

  it("does not create a movement when stock stays the same", () => {
    expect(stockAdjustmentFromEdit(7, 7)).toBeNull();
  });

  it("rejects negative or fractional stock values", () => {
    expect(() => stockAdjustmentFromEdit(1, -1)).toThrow("非負整數");
    expect(() => stockAdjustmentFromEdit(1, 2.5)).toThrow("非負整數");
  });
});
