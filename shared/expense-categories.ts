export const expenseCategories = [
  "rent",
  "utilities",
  "payroll",
  "inventory",
  "shipping",
  "packaging",
  "equipment",
  "marketing",
  "other",
] as const;

export type ExpenseCategory = (typeof expenseCategories)[number];

export const expenseCategoryLabels: Record<ExpenseCategory, string> = {
  rent: "租金",
  utilities: "水電網路",
  payroll: "人事",
  inventory: "進貨（手動記錄）",
  shipping: "運費",
  packaging: "包材耗材",
  equipment: "設備維修",
  marketing: "行銷廣告",
  other: "其他",
};
