export function stockAdjustmentFromEdit(beforeStock: number, afterStock: number) {
  if (!Number.isInteger(beforeStock) || beforeStock < 0 || !Number.isInteger(afterStock) || afterStock < 0) {
    throw new Error("庫存必須是非負整數");
  }

  if (beforeStock === afterStock) return null;

  return {
    quantity: afterStock - beforeStock,
    beforeStock,
    afterStock,
  };
}
