import {
  boolean,
  index,
  int,
  mysqlEnum,
  mysqlTable,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";

/**
 * Core user table backing the Manus OAuth flow.
 * POS staff attribution uses the separate `staff` table below.
 */
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

export const staff = mysqlTable("staff", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 80 }).notNull(),
  role: mysqlEnum("role", ["owner", "manager", "cashier"]).default("cashier").notNull(),
  phone: varchar("phone", { length: 32 }),
  color: varchar("color", { length: 16 }).default("#214E3B").notNull(),
  active: boolean("active").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const staffCredentials = mysqlTable(
  "staffCredentials",
  {
    id: int("id").autoincrement().primaryKey(),
    staffId: int("staffId").notNull(),
    username: varchar("username", { length: 32 }).notNull(),
    passwordHash: varchar("passwordHash", { length: 255 }).notNull(),
    mustChangePassword: boolean("mustChangePassword").default(true).notNull(),
    failedAttempts: int("failedAttempts").default(0).notNull(),
    lockedUntil: timestamp("lockedUntil"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => ({
    staffUnique: uniqueIndex("staff_credentials_staff_unique").on(table.staffId),
    usernameUnique: uniqueIndex("staff_credentials_username_unique").on(table.username),
  })
);

export const staffSessions = mysqlTable(
  "staffSessions",
  {
    id: int("id").autoincrement().primaryKey(),
    staffId: int("staffId").notNull(),
    manusOpenId: varchar("manusOpenId", { length: 64 }).notNull(),
    tokenHash: varchar("tokenHash", { length: 64 }).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    expiresAt: timestamp("expiresAt").notNull(),
    revokedAt: timestamp("revokedAt"),
  },
  table => ({
    tokenUnique: uniqueIndex("staff_sessions_token_hash_unique").on(table.tokenHash),
    staffIdx: index("staff_sessions_staff_idx").on(table.staffId),
    expiresIdx: index("staff_sessions_expires_idx").on(table.expiresAt),
  })
);

export const categories = mysqlTable("categories", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 80 }).notNull(),
  color: varchar("color", { length: 16 }).default("#214E3B").notNull(),
  icon: varchar("icon", { length: 32 }).default("Package").notNull(),
  sortOrder: int("sortOrder").default(0).notNull(),
  active: boolean("active").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const products = mysqlTable(
  "products",
  {
    id: int("id").autoincrement().primaryKey(),
    name: varchar("name", { length: 160 }).notNull(),
    brand: varchar("brand", { length: 120 }),
    variantGroupId: varchar("variantGroupId", { length: 36 }),
    variantName: varchar("variantName", { length: 100 }),
    salesType: mysqlEnum("salesType", ["supply", "live_animal"]).default("supply").notNull(),
    sku: varchar("sku", { length: 64 }).notNull(),
    barcode: varchar("barcode", { length: 64 }),
    categoryId: int("categoryId"),
    price: int("price").default(0).notNull(),
    cost: int("cost").default(0).notNull(),
    stock: int("stock").default(0).notNull(),
    safetyStock: int("safetyStock").default(5).notNull(),
    unit: varchar("unit", { length: 16 }).default("個").notNull(),
    description: text("description"),
    emoji: varchar("emoji", { length: 16 }).default("🐹").notNull(),
    active: boolean("active").default(true).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => ({
    skuUnique: uniqueIndex("products_sku_unique").on(table.sku),
    barcodeUnique: uniqueIndex("products_barcode_unique").on(table.barcode),
    categoryIdx: index("products_category_idx").on(table.categoryId),
    variantGroupIdx: index("products_variant_group_idx").on(table.variantGroupId),
    activeIdx: index("products_active_idx").on(table.active),
  })
);

export const customers = mysqlTable(
  "customers",
  {
    id: int("id").autoincrement().primaryKey(),
    name: varchar("name", { length: 80 }).notNull(),
    phone: varchar("phone", { length: 32 }).notNull(),
    birthday: varchar("birthday", { length: 10 }),
    points: int("points").default(0).notNull(),
    totalSpent: int("totalSpent").default(0).notNull(),
    visitCount: int("visitCount").default(0).notNull(),
    notes: text("notes"),
    lastVisitAt: timestamp("lastVisitAt"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => ({
    phoneUnique: uniqueIndex("customers_phone_unique").on(table.phone),
  })
);

export const suppliers = mysqlTable("suppliers", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 120 }).notNull(),
  contactName: varchar("contactName", { length: 80 }),
  phone: varchar("phone", { length: 32 }),
  email: varchar("email", { length: 160 }),
  address: varchar("address", { length: 255 }),
  notes: text("notes"),
  active: boolean("active").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const purchaseOrders = mysqlTable(
  "purchaseOrders",
  {
    id: int("id").autoincrement().primaryKey(),
    orderNo: varchar("orderNo", { length: 32 }).notNull(),
    supplierId: int("supplierId").notNull(),
    status: mysqlEnum("status", ["draft", "ordered", "received", "cancelled"]).default("ordered").notNull(),
    subtotal: int("subtotal").default(0).notNull(),
    total: int("total").default(0).notNull(),
    expectedDate: varchar("expectedDate", { length: 10 }),
    receivedAt: timestamp("receivedAt"),
    notes: text("notes"),
    createdBy: int("createdBy"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => ({
    orderNoUnique: uniqueIndex("purchase_orders_no_unique").on(table.orderNo),
    supplierIdx: index("purchase_orders_supplier_idx").on(table.supplierId),
    statusIdx: index("purchase_orders_status_idx").on(table.status),
  })
);

export const purchaseOrderItems = mysqlTable(
  "purchaseOrderItems",
  {
    id: int("id").autoincrement().primaryKey(),
    purchaseOrderId: int("purchaseOrderId").notNull(),
    productId: int("productId").notNull(),
    productName: varchar("productName", { length: 160 }).notNull(),
    quantity: int("quantity").default(0).notNull(),
    unitCost: int("unitCost").default(0).notNull(),
    total: int("total").default(0).notNull(),
  },
  table => ({
    purchaseIdx: index("purchase_items_purchase_idx").on(table.purchaseOrderId),
  })
);

export const preorders = mysqlTable(
  "preorders",
  {
    id: int("id").autoincrement().primaryKey(),
    orderNo: varchar("orderNo", { length: 32 }).notNull(),
    customerName: varchar("customerName", { length: 80 }).notNull(),
    customerPhone: varchar("customerPhone", { length: 32 }).notNull(),
    status: mysqlEnum("status", ["ordered", "arrived", "picked_up", "cancelled"]).default("ordered").notNull(),
    total: int("total").default(0).notNull(),
    deposit: int("deposit").default(0).notNull(),
    expectedDate: varchar("expectedDate", { length: 10 }),
    arrivedAt: timestamp("arrivedAt"),
    pickedUpAt: timestamp("pickedUpAt"),
    cancelledAt: timestamp("cancelledAt"),
    notes: text("notes"),
    createdBy: int("createdBy"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => ({
    orderNoUnique: uniqueIndex("preorders_no_unique").on(table.orderNo),
    statusIdx: index("preorders_status_idx").on(table.status),
    phoneIdx: index("preorders_phone_idx").on(table.customerPhone),
    expectedDateIdx: index("preorders_expected_date_idx").on(table.expectedDate),
  })
);

export const preorderItems = mysqlTable(
  "preorderItems",
  {
    id: int("id").autoincrement().primaryKey(),
    preorderId: int("preorderId").notNull(),
    productId: int("productId").notNull(),
    productName: varchar("productName", { length: 160 }).notNull(),
    variantName: varchar("variantName", { length: 100 }),
    sku: varchar("sku", { length: 64 }).notNull(),
    quantity: int("quantity").default(1).notNull(),
    unitPrice: int("unitPrice").default(0).notNull(),
    total: int("total").default(0).notNull(),
  },
  table => ({
    preorderIdx: index("preorder_items_preorder_idx").on(table.preorderId),
    productIdx: index("preorder_items_product_idx").on(table.productId),
  })
);

export const sales = mysqlTable(
  "sales",
  {
    id: int("id").autoincrement().primaryKey(),
    saleNo: varchar("saleNo", { length: 32 }).notNull(),
    customerId: int("customerId"),
    staffId: int("staffId"),
    shiftId: int("shiftId"),
    subtotal: int("subtotal").default(0).notNull(),
    discountAmount: int("discountAmount").default(0).notNull(),
    pointsDiscount: int("pointsDiscount").default(0).notNull(),
    pointsEarned: int("pointsEarned").default(0).notNull(),
    taxAmount: int("taxAmount").default(0).notNull(),
    total: int("total").default(0).notNull(),
    costTotal: int("costTotal").default(0).notNull(),
    paymentFee: int("paymentFee").default(0).notNull(),
    paymentFeeRateBps: int("paymentFeeRateBps").default(0).notNull(),
    paymentMethod: mysqlEnum("paymentMethod", ["cash", "card", "linepay", "transfer"]).default("cash").notNull(),
    cashReceived: int("cashReceived").default(0).notNull(),
    changeDue: int("changeDue").default(0).notNull(),
    status: mysqlEnum("status", ["completed", "partially_refunded", "refunded", "void"]).default("completed").notNull(),
    note: text("note"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  table => ({
    saleNoUnique: uniqueIndex("sales_no_unique").on(table.saleNo),
    customerIdx: index("sales_customer_idx").on(table.customerId),
    createdAtIdx: index("sales_created_at_idx").on(table.createdAt),
    statusIdx: index("sales_status_idx").on(table.status),
  })
);

export const saleItems = mysqlTable(
  "saleItems",
  {
    id: int("id").autoincrement().primaryKey(),
    saleId: int("saleId").notNull(),
    productId: int("productId"),
    salesType: mysqlEnum("salesType", ["supply", "live_animal"]).default("supply").notNull(),
    productName: varchar("productName", { length: 160 }).notNull(),
    sku: varchar("sku", { length: 64 }).notNull(),
    quantity: int("quantity").default(0).notNull(),
    returnedQty: int("returnedQty").default(0).notNull(),
    unitPrice: int("unitPrice").default(0).notNull(),
    unitCost: int("unitCost").default(0).notNull(),
    discountAmount: int("discountAmount").default(0).notNull(),
    lineTotal: int("lineTotal").default(0).notNull(),
  },
  table => ({
    saleIdx: index("sale_items_sale_idx").on(table.saleId),
    productIdx: index("sale_items_product_idx").on(table.productId),
  })
);

export const saleReturns = mysqlTable(
  "saleReturns",
  {
    id: int("id").autoincrement().primaryKey(),
    returnNo: varchar("returnNo", { length: 32 }).notNull(),
    saleId: int("saleId").notNull(),
    staffId: int("staffId"),
    total: int("total").default(0).notNull(),
    refundMethod: mysqlEnum("refundMethod", ["cash", "card", "linepay", "transfer", "store_credit"]).default("cash").notNull(),
    reason: text("reason"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  table => ({
    returnNoUnique: uniqueIndex("returns_no_unique").on(table.returnNo),
    saleIdx: index("returns_sale_idx").on(table.saleId),
  })
);

export const saleReturnItems = mysqlTable(
  "saleReturnItems",
  {
    id: int("id").autoincrement().primaryKey(),
    returnId: int("returnId").notNull(),
    saleItemId: int("saleItemId").notNull(),
    productId: int("productId"),
    quantity: int("quantity").default(0).notNull(),
    unitPrice: int("unitPrice").default(0).notNull(),
    total: int("total").default(0).notNull(),
    restock: boolean("restock").default(true).notNull(),
  },
  table => ({
    returnIdx: index("return_items_return_idx").on(table.returnId),
  })
);

export const stockMovements = mysqlTable(
  "stockMovements",
  {
    id: int("id").autoincrement().primaryKey(),
    productId: int("productId").notNull(),
    type: mysqlEnum("type", ["initial", "sale", "return", "purchase", "adjustment", "damage"]).notNull(),
    quantity: int("quantity").notNull(),
    beforeStock: int("beforeStock").default(0).notNull(),
    afterStock: int("afterStock").default(0).notNull(),
    reference: varchar("reference", { length: 64 }),
    note: text("note"),
    staffId: int("staffId"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  table => ({
    productIdx: index("stock_movements_product_idx").on(table.productId),
    createdAtIdx: index("stock_movements_created_at_idx").on(table.createdAt),
  })
);

export const shifts = mysqlTable(
  "shifts",
  {
    id: int("id").autoincrement().primaryKey(),
    staffId: int("staffId"),
    openingFloat: int("openingFloat").default(0).notNull(),
    closingFloat: int("closingFloat"),
    expectedCash: int("expectedCash"),
    actualCash: int("actualCash"),
    difference: int("difference"),
    totalSales: int("totalSales").default(0).notNull(),
    cashSales: int("cashSales").default(0).notNull(),
    ordersCount: int("ordersCount").default(0).notNull(),
    status: mysqlEnum("status", ["open", "closed"]).default("open").notNull(),
    openedAt: timestamp("openedAt").defaultNow().notNull(),
    closedAt: timestamp("closedAt"),
    note: text("note"),
  },
  table => ({
    statusIdx: index("shifts_status_idx").on(table.status),
  })
);

export const expenses = mysqlTable(
  "expenses",
  {
    id: int("id").autoincrement().primaryKey(),
    expenseDate: varchar("expenseDate", { length: 10 }).notNull(),
    category: mysqlEnum("category", ["rent", "utilities", "payroll", "inventory", "shipping", "packaging", "equipment", "marketing", "other"]).notNull(),
    title: varchar("title", { length: 120 }).notNull(),
    amount: int("amount").notNull(),
    note: text("note"),
    staffId: int("staffId"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => ({
    dateIdx: index("expenses_date_idx").on(table.expenseDate),
    categoryDateIdx: index("expenses_category_date_idx").on(table.category, table.expenseDate),
  })
);

export const storeSettings = mysqlTable("storeSettings", {
  id: int("id").primaryKey(),
  storeName: varchar("storeName", { length: 120 }).default("熊星研所").notNull(),
  taxId: varchar("taxId", { length: 32 }).default("").notNull(),
  phone: varchar("phone", { length: 32 }).default("").notNull(),
  address: varchar("address", { length: 255 }).default("").notNull(),
  receiptFooter: text("receiptFooter"),
  taxRate: int("taxRate").default(5).notNull(),
  pointsRate: int("pointsRate").default(100).notNull(),
  pointsValue: int("pointsValue").default(1).notNull(),
  linePayFeeRateBps: int("linePayFeeRateBps").default(231).notNull(),
  lowStockThreshold: int("lowStockThreshold").default(5).notNull(),
  allowNegativeStock: boolean("allowNegativeStock").default(false).notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const sequences = mysqlTable("sequences", {
  key: varchar("key", { length: 64 }).primaryKey(),
  value: int("value").default(0).notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type Staff = typeof staff.$inferSelect;
export type StaffCredential = typeof staffCredentials.$inferSelect;
export type StaffSession = typeof staffSessions.$inferSelect;
export type Category = typeof categories.$inferSelect;
export type Product = typeof products.$inferSelect;
export type Customer = typeof customers.$inferSelect;
export type Supplier = typeof suppliers.$inferSelect;
export type PurchaseOrder = typeof purchaseOrders.$inferSelect;
export type PurchaseOrderItem = typeof purchaseOrderItems.$inferSelect;
export type Sale = typeof sales.$inferSelect;
export type SaleItem = typeof saleItems.$inferSelect;
export type SaleReturn = typeof saleReturns.$inferSelect;
export type SaleReturnItem = typeof saleReturnItems.$inferSelect;
export type StockMovement = typeof stockMovements.$inferSelect;
export type Shift = typeof shifts.$inferSelect;
export type Expense = typeof expenses.$inferSelect;
export type StoreSettings = typeof storeSettings.$inferSelect;
