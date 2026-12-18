import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, gte, inArray, like, lte, or, sql } from "drizzle-orm";
import {
  categories,
  customers,
  expenses,
  products,
  preorderItems,
  preorders,
  purchaseOrderItems,
  purchaseOrders,
  saleItems,
  saleReturnItems,
  saleReturns,
  sales,
  sequences,
  shifts,
  staff,
  stockMovements,
  storeSettings,
  suppliers,
} from "../../drizzle/schema";
import { getDb } from "../db";
import { revokeStaffSessions } from "./auth";
import { getExpenseMonthBounds, summarizeExpenses, type ExpenseCategory } from "./expense-utils";
import { stockAdjustmentFromEdit } from "./stock-utils";

export type PosDb = NonNullable<Awaited<ReturnType<typeof getDb>>>;

export async function dbOrThrow(): Promise<PosDb> {
  const db = await getDb();
  if (!db) throw new Error("資料庫暫時無法連線");
  return db;
}

export const TAIWAN_TIME_ZONE = "Asia/Taipei";

export function taipeiDateString(date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TAIWAN_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function startOfTaipeiDay(dateString = taipeiDateString()): Date {
  return new Date(`${dateString}T00:00:00+08:00`);
}

export function endOfTaipeiDay(dateString = taipeiDateString()): Date {
  return new Date(`${dateString}T23:59:59.999+08:00`);
}

export function rangeFromDates(start?: string, end?: string) {
  const from = startOfTaipeiDay(start || taipeiDateString());
  const to = endOfTaipeiDay(end || start || taipeiDateString());
  return { from, to };
}

export function memberTier(totalSpent: number) {
  if (totalSpent >= 20000) return { key: "diamond", name: "鑽星會員", color: "#5B7FA6" };
  if (totalSpent >= 8000) return { key: "gold", name: "金星會員", color: "#B98226" };
  if (totalSpent >= 3000) return { key: "silver", name: "銀星會員", color: "#71808B" };
  return { key: "regular", name: "一般會員", color: "#7B7164" };
}

function withTier<T extends { totalSpent: number }>(customer: T) {
  return { ...customer, tier: memberTier(customer.totalSpent) };
}

function affectedRows(result: unknown): number {
  const first = Array.isArray(result) ? result[0] : result;
  return Number((first as { affectedRows?: number } | null)?.affectedRows ?? 0);
}

function insertId(result: unknown): number {
  const first = Array.isArray(result) ? result[0] : result;
  return Number((first as { insertId?: number } | null)?.insertId ?? 0);
}

export async function nextNumber(tx: any, key: string, prefix: string) {
  const [existing] = await tx.select().from(sequences).where(eq(sequences.key, key)).for("update");
  let next = 1;
  if (existing) {
    next = existing.value + 1;
    await tx.update(sequences).set({ value: next }).where(eq(sequences.key, key));
  } else {
    await tx.insert(sequences).values({ key, value: 1 });
  }
  const date = taipeiDateString().replaceAll("-", "");
  return `${prefix}-${date}-${String(next).padStart(4, "0")}`;
}

/* -------------------------------------------------------------------------- */
/* Store settings, staff and categories                                       */
/* -------------------------------------------------------------------------- */

export async function getSettings() {
  const db = await dbOrThrow();
  const [settings] = await db.select().from(storeSettings).where(eq(storeSettings.id, 1)).limit(1);
  if (settings) return settings;
  await db.insert(storeSettings).values({ id: 1 }).onDuplicateKeyUpdate({ set: { id: 1 } });
  const [created] = await db.select().from(storeSettings).where(eq(storeSettings.id, 1)).limit(1);
  return created;
}

export async function updateSettings(input: Partial<typeof storeSettings.$inferInsert>) {
  const db = await dbOrThrow();
  await getSettings();
  await db.update(storeSettings).set(input).where(eq(storeSettings.id, 1));
  return getSettings();
}

export async function listStaff(includeInactive = false) {
  const db = await dbOrThrow();
  const query = db.select().from(staff);
  const rows = includeInactive
    ? await query.orderBy(asc(staff.id))
    : await query.where(eq(staff.active, true)).orderBy(asc(staff.id));
  return rows;
}

export async function createStaff(input: typeof staff.$inferInsert) {
  const db = await dbOrThrow();
  const result = await db.insert(staff).values(input);
  const [row] = await db.select().from(staff).where(eq(staff.id, insertId(result))).limit(1);
  return row;
}

export async function updateStaff(id: number, input: Partial<typeof staff.$inferInsert>) {
  const db = await dbOrThrow();
  const [current] = await db.select().from(staff).where(eq(staff.id, id)).limit(1);
  if (!current) throw new Error("找不到員工");
  if (input.active === false) {
    if (current.role === "owner") {
      const activeOwners = await db
        .select({ count: sql<number>`count(*)` })
        .from(staff)
        .where(and(eq(staff.role, "owner"), eq(staff.active, true)));
      if (Number(activeOwners[0]?.count ?? 0) <= 1) {
        throw new Error("至少需要保留一位啟用中的店長");
      }
    }
  }
  await db.update(staff).set(input).where(eq(staff.id, id));
  if (input.active !== undefined || input.role !== undefined) await revokeStaffSessions(id);
  const [row] = await db.select().from(staff).where(eq(staff.id, id)).limit(1);
  return row;
}

export async function listCategories() {
  const db = await dbOrThrow();
  const rows = await db.select().from(categories).orderBy(asc(categories.sortOrder), asc(categories.id));
  const counts = await db
    .select({ categoryId: products.categoryId, count: sql<number>`count(*)` })
    .from(products)
    .where(eq(products.active, true))
    .groupBy(products.categoryId);
  const countMap = new Map(counts.map(row => [row.categoryId, Number(row.count)]));
  return rows.map(row => ({ ...row, productCount: countMap.get(row.id) ?? 0 }));
}

export async function createCategory(input: typeof categories.$inferInsert) {
  const db = await dbOrThrow();
  const result = await db.insert(categories).values(input);
  const [row] = await db.select().from(categories).where(eq(categories.id, insertId(result))).limit(1);
  return row;
}

export async function updateCategory(id: number, input: Partial<typeof categories.$inferInsert>) {
  const db = await dbOrThrow();
  await db.update(categories).set(input).where(eq(categories.id, id));
  const [row] = await db.select().from(categories).where(eq(categories.id, id)).limit(1);
  return row;
}

export async function deleteCategory(id: number) {
  const db = await dbOrThrow();
  return db.transaction(async tx => {
    const [category] = await tx.select({ id: categories.id }).from(categories).where(eq(categories.id, id)).limit(1);
    if (!category) throw new Error("找不到此分類，請重新整理後再試。");

    const [usage] = await tx
      .select({ count: sql<number>`count(*)` })
      .from(products)
      .where(eq(products.categoryId, id));
    const detachedProductCount = Number(usage?.count ?? 0);

    if (detachedProductCount > 0) {
      await tx.update(products).set({ categoryId: null }).where(eq(products.categoryId, id));
    }
    await tx.delete(categories).where(eq(categories.id, id));
    return { id, detachedProductCount };
  });
}

/* -------------------------------------------------------------------------- */
/* Products and inventory                                                     */
/* -------------------------------------------------------------------------- */

export async function listProducts(input: {
  search?: string;
  categoryId?: number;
  status?: "active" | "inactive" | "all";
  lowStock?: boolean;
  includeInactive?: boolean;
}) {
  const db = await dbOrThrow();
  const filters = [];
  if (input.search?.trim()) {
    const term = `%${input.search.trim()}%`;
    filters.push(or(like(products.name, term), like(products.brand, term), like(products.variantName, term), like(products.sku, term), like(products.barcode, term)));
  }
  if (input.categoryId) filters.push(eq(products.categoryId, input.categoryId));
  if (!input.includeInactive && input.status !== "all" && input.status !== "inactive") {
    filters.push(eq(products.active, true));
  }
  if (input.status === "inactive") filters.push(eq(products.active, false));
  if (input.lowStock) filters.push(lte(products.stock, products.safetyStock));

  const rows = await db
    .select({
      product: products,
      categoryName: categories.name,
      categoryColor: categories.color,
    })
    .from(products)
    .leftJoin(categories, eq(products.categoryId, categories.id))
    .where(filters.length ? and(...filters) : undefined)
    .orderBy(asc(products.name));

  return rows.map(row => ({
    ...row.product,
    categoryName: row.categoryName ?? "未分類",
    categoryColor: row.categoryColor ?? "#7B7164",
    margin: row.product.price > 0 ? Math.round(((row.product.price - row.product.cost) / row.product.price) * 100) : 0,
  }));
}

export async function getProduct(id: number) {
  const db = await dbOrThrow();
  const [row] = await db.select().from(products).where(eq(products.id, id)).limit(1);
  return row;
}

async function ensureProductIdentifiersAvailable(
  db: PosDb,
  identifiers: { sku: string; barcode?: string | null }[],
  excludeId?: number,
) {
  const skuValues = identifiers.map(item => item.sku.trim());
  const barcodeValues = identifiers.map(item => item.barcode?.trim()).filter((value): value is string => Boolean(value));
  const skuKeys = skuValues.map(value => value.toLowerCase());
  const barcodeKeys = barcodeValues.map(value => value.toLowerCase());
  if (new Set(skuKeys).size !== skuKeys.length) throw new Error("每個規格的 SKU 必須不同");
  if (new Set(barcodeKeys).size !== barcodeKeys.length) throw new Error("每個規格的條碼必須不同");

  const filters = [inArray(products.sku, skuValues)];
  if (barcodeValues.length) filters.push(inArray(products.barcode, barcodeValues));
  const matches = await db
    .select({ id: products.id, sku: products.sku, barcode: products.barcode })
    .from(products)
    .where(or(...filters));
  const existing = matches.filter(row => row.id !== excludeId);
  const existingSkus = new Set(existing.map(row => row.sku.toLowerCase()));
  const existingBarcodes = new Set(existing.map(row => row.barcode?.toLowerCase()).filter(Boolean));
  for (const item of identifiers) {
    const sku = item.sku.trim();
    if (existingSkus.has(sku.toLowerCase())) throw new Error(`SKU「${sku}」已被使用，請改用不同 SKU。`);
    const barcode = item.barcode?.trim();
    if (barcode && existingBarcodes.has(barcode.toLowerCase())) throw new Error(`條碼「${barcode}」已被使用，請改用不同條碼。`);
  }
}

export async function createProduct(input: typeof products.$inferInsert) {
  const db = await dbOrThrow();
  await ensureProductIdentifiersAvailable(db, [{ sku: input.sku, barcode: input.barcode }]);
  const result = await db.insert(products).values(input);
  const id = insertId(result);
  await db.insert(stockMovements).values({
    productId: id,
    type: "initial",
    quantity: Number(input.stock ?? 0),
    beforeStock: 0,
    afterStock: Number(input.stock ?? 0),
    reference: "商品建立",
    note: "建立商品時的初始庫存",
  });
  return getProduct(id);
}

export async function createProductVariants(input: {
  name: string;
  brand?: string | null;
  categoryId?: number | null;
  salesType?: "supply" | "live_animal";
  safetyStock: number;
  unit: string;
  description?: string | null;
  variants: { variantName: string; sku: string; barcode?: string | null; price: number; cost: number; stock: number }[];
}) {
  const db = await dbOrThrow();
  await ensureProductIdentifiersAvailable(db, input.variants);
  const groupId = randomUUID();
  try {
    return await db.transaction(async tx => {
      const ids: number[] = [];
      for (const variant of input.variants) {
        const result = await tx.insert(products).values({
          name: input.name,
          brand: input.brand ?? null,
          variantGroupId: groupId,
          variantName: variant.variantName,
          salesType: input.salesType ?? "supply",
          sku: variant.sku,
          barcode: variant.barcode || null,
          categoryId: input.categoryId ?? null,
          price: variant.price,
          cost: variant.cost,
          stock: variant.stock,
          safetyStock: input.safetyStock,
          unit: input.unit,
          description: input.description ?? null,
          emoji: "",
          active: true,
        });
        const id = insertId(result);
        ids.push(id);
        await tx.insert(stockMovements).values({
          productId: id,
          type: "initial",
          quantity: variant.stock,
          beforeStock: 0,
          afterStock: variant.stock,
          reference: "商品建立",
          note: `建立規格「${variant.variantName}」的初始庫存`,
        });
      }
      return tx.select().from(products).where(inArray(products.id, ids));
    });
  } catch (error) {
    if ((error as { code?: string } | null)?.code === "ER_DUP_ENTRY") {
      throw new Error("SKU 或條碼已被使用，請檢查每項規格後重試。");
    }
    throw error;
  }
}

export async function convertProductToVariants(input: {
  id: number;
  name: string;
  firstVariantName: string;
  variants: { variantName: string; sku: string; barcode?: string | null; price: number; cost: number; stock: number }[];
}) {
  if (!input.name.trim()) throw new Error("請輸入商品名稱");
  if (!input.firstVariantName.trim()) throw new Error("請填寫第一個規格名稱");
  if (!input.variants.length || input.variants.length > 29) throw new Error("新增規格數量必須介於 1 至 29 項");
  if (input.variants.some(variant => !variant.variantName.trim() || !variant.sku.trim())) {
    throw new Error("規格名稱與 SKU 不可空白");
  }
  if (input.variants.some(variant =>
    [variant.price, variant.cost, variant.stock].some(value => !Number.isInteger(value) || value < 0)
  )) {
    throw new Error("價格、成本與庫存必須是非負整數");
  }

  const db = await dbOrThrow();
  try {
    return await db.transaction(async tx => {
      const [base] = await tx.select().from(products).where(eq(products.id, input.id)).for("update");
      if (!base) throw new Error("找不到此商品，請重新整理後再試。");
      if (base.variantGroupId) throw new Error("此商品已是規格商品，無法再次轉換。");

      await ensureProductIdentifiersAvailable(
        tx as unknown as PosDb,
        [{ sku: base.sku, barcode: base.barcode }, ...input.variants],
        base.id,
      );

      const variantGroupId = randomUUID();
      await tx.update(products).set({
        name: input.name.trim(),
        variantGroupId,
        variantName: input.firstVariantName.trim(),
      }).where(eq(products.id, base.id));

      const ids = [base.id];
      for (const variant of input.variants) {
        const result = await tx.insert(products).values({
          name: input.name.trim(),
          brand: base.brand,
          variantGroupId,
          variantName: variant.variantName.trim(),
          salesType: base.salesType,
          sku: variant.sku.trim(),
          barcode: variant.barcode?.trim() || null,
          categoryId: base.categoryId,
          price: variant.price,
          cost: variant.cost,
          stock: variant.stock,
          safetyStock: base.safetyStock,
          unit: base.unit,
          description: base.description,
          active: base.active,
        });
        const id = insertId(result);
        ids.push(id);
        await tx.insert(stockMovements).values({
          productId: id,
          type: "initial",
          quantity: variant.stock,
          beforeStock: 0,
          afterStock: variant.stock,
          reference: "商品規格轉換",
          note: `轉換商品時建立規格「${variant.variantName.trim()}」的初始庫存`,
        });
      }
      return tx.select().from(products).where(inArray(products.id, ids));
    });
  } catch (error) {
    if ((error as { code?: string } | null)?.code === "ER_DUP_ENTRY") {
      throw new Error("SKU 或條碼已被使用，請檢查每項規格後重試。");
    }
    throw error;
  }
}

export async function updateProduct(id: number, input: Partial<typeof products.$inferInsert>, staffId?: number) {
  const db = await dbOrThrow();
  const current = await getProduct(id);
  if (!current) throw new Error("找不到商品，請重新整理後再試。");
  await ensureProductIdentifiersAvailable(db, [{ sku: input.sku ?? current.sku, barcode: input.barcode === undefined ? current.barcode : input.barcode }], id);
  await db.transaction(async tx => {
    const [lockedProduct] = await tx.select().from(products).where(eq(products.id, id)).for("update");
    if (!lockedProduct) throw new Error("找不到商品，請重新整理後再試。");
    const stockChange = input.stock === undefined ? null : stockAdjustmentFromEdit(lockedProduct.stock, input.stock);
    await tx.update(products).set(input).where(eq(products.id, id));
    if (stockChange) {
      await tx.insert(stockMovements).values({
        productId: id,
        type: "adjustment",
        ...stockChange,
        reference: "商品編輯",
        note: "透過商品編輯直接調整目前庫存",
        staffId: staffId ?? null,
      });
    }
  });
  return getProduct(id);
}

export async function deleteProduct(id: number) {
  const db = await dbOrThrow();
  const [saleRef] = await db.select({ count: sql<number>`count(*)` }).from(saleItems).where(eq(saleItems.productId, id));
  const [poRef] = await db
    .select({ count: sql<number>`count(*)` })
    .from(purchaseOrderItems)
    .where(eq(purchaseOrderItems.productId, id));
  const referenced = Number(saleRef?.count ?? 0) + Number(poRef?.count ?? 0) > 0;
  if (referenced) {
    await db.update(products).set({ active: false }).where(eq(products.id, id));
    return { deleted: false, archived: true };
  }
  await db.delete(products).where(eq(products.id, id));
  return { deleted: true, archived: false };
}

export async function inventoryOverview() {
  const db = await dbOrThrow();
  const rows = await db
    .select({
      product: products,
      categoryName: categories.name,
    })
    .from(products)
    .leftJoin(categories, eq(products.categoryId, categories.id))
    .orderBy(asc(products.stock));
  const active = rows.filter(row => row.product.active);
  return {
    products: rows.map(row => ({ ...row.product, categoryName: row.categoryName ?? "未分類" })),
    summary: {
      skuCount: active.length,
      totalUnits: active.reduce((sum, row) => sum + row.product.stock, 0),
      inventoryValue: active.reduce((sum, row) => sum + row.product.stock * row.product.cost, 0),
      retailValue: active.reduce((sum, row) => sum + row.product.stock * row.product.price, 0),
      lowStockCount: active.filter(row => row.product.stock > 0 && row.product.stock <= row.product.safetyStock).length,
      outOfStockCount: active.filter(row => row.product.stock <= 0).length,
    },
  };
}

export async function adjustStock(input: {
  productId: number;
  quantity: number;
  type: "adjustment" | "damage";
  note?: string;
  staffId?: number;
}) {
  if (!Number.isInteger(input.quantity) || input.quantity === 0) throw new Error("調整數量必須是大於 0 或小於 0 的整數");
  const db = await dbOrThrow();
  return db.transaction(async tx => {
    const [product] = await tx.select().from(products).where(eq(products.id, input.productId)).for("update");
    if (!product) throw new Error("找不到商品");
    const after = product.stock + input.quantity;
    if (after < 0) throw new Error(`調整後庫存不可為負數（目前 ${product.stock} ${product.unit}）`);
    await tx.update(products).set({ stock: after }).where(eq(products.id, product.id));
    await tx.insert(stockMovements).values({
      productId: product.id,
      type: input.type,
      quantity: input.quantity,
      beforeStock: product.stock,
      afterStock: after,
      reference: input.type === "damage" ? "報損" : "手動盤點",
      note: input.note?.trim() || null,
      staffId: input.staffId ?? null,
    });
    return { productId: product.id, beforeStock: product.stock, afterStock: after };
  });
}

export async function listStockMovements(input: { productId?: number; limit?: number }) {
  const db = await dbOrThrow();
  const filters = input.productId ? [eq(stockMovements.productId, input.productId)] : [];
  const rows = await db
    .select({
      movement: stockMovements,
      productName: products.name,
      variantName: products.variantName,
      productUnit: products.unit,
      staffName: staff.name,
    })
    .from(stockMovements)
    .leftJoin(products, eq(stockMovements.productId, products.id))
    .leftJoin(staff, eq(stockMovements.staffId, staff.id))
    .where(filters.length ? and(...filters) : undefined)
    .orderBy(desc(stockMovements.createdAt))
    .limit(input.limit ?? 100);
  return rows.map(row => ({
    ...row.movement,
    productName: row.productName
      ? row.variantName ? `${row.productName} · ${row.variantName}` : row.productName
      : "已刪除商品",
    productUnit: row.productUnit ?? "個",
    staffName: row.staffName ?? "系統",
  }));
}

/* -------------------------------------------------------------------------- */
/* Customers                                                                  */
/* -------------------------------------------------------------------------- */

export async function listCustomers(input: { search?: string; tier?: string } = {}) {
  const db = await dbOrThrow();
  const filters = [];
  if (input.search?.trim()) {
    const term = `%${input.search.trim()}%`;
    filters.push(or(like(customers.name, term), like(customers.phone, term)));
  }
  const rows = await db
    .select()
    .from(customers)
    .where(filters.length ? and(...filters) : undefined)
    .orderBy(desc(customers.totalSpent), desc(customers.id));
  const enriched = rows.map(withTier);
  return input.tier ? enriched.filter(row => row.tier.key === input.tier) : enriched;
}

export async function getCustomer(id: number) {
  const db = await dbOrThrow();
  const [row] = await db.select().from(customers).where(eq(customers.id, id)).limit(1);
  if (!row) return null;
  const recent = await db
    .select({
      sale: sales,
      staffName: staff.name,
    })
    .from(sales)
    .leftJoin(staff, eq(sales.staffId, staff.id))
    .where(eq(sales.customerId, id))
    .orderBy(desc(sales.createdAt))
    .limit(8);
  return {
    ...withTier(row),
    recentSales: recent.map(item => ({ ...item.sale, staffName: item.staffName ?? "店員" })),
  };
}

export async function createCustomer(input: typeof customers.$inferInsert) {
  const db = await dbOrThrow();
  const phone = input.phone.trim();
  const [existing] = await db.select().from(customers).where(eq(customers.phone, phone)).limit(1);
  if (existing) throw new Error("這個手機號碼已經是會員");
  const result = await db.insert(customers).values({ ...input, phone });
  const [row] = await db.select().from(customers).where(eq(customers.id, insertId(result))).limit(1);
  return withTier(row);
}

export async function updateCustomer(id: number, input: Partial<typeof customers.$inferInsert>) {
  const db = await dbOrThrow();
  if (input.phone) {
    const [existing] = await db.select().from(customers).where(eq(customers.phone, input.phone)).limit(1);
    if (existing && existing.id !== id) throw new Error("這個手機號碼已經是其他會員");
  }
  await db.update(customers).set(input).where(eq(customers.id, id));
  const [row] = await db.select().from(customers).where(eq(customers.id, id)).limit(1);
  return row ? withTier(row) : null;
}

export async function adjustCustomerPoints(id: number, delta: number) {
  if (!Number.isInteger(delta) || delta === 0) throw new Error("點數調整必須是非零整數");
  const db = await dbOrThrow();
  const [row] = await db.select().from(customers).where(eq(customers.id, id)).for("update");
  if (!row) throw new Error("找不到會員");
  if (row.points + delta < 0) throw new Error("會員點數不可低於 0");
  await db.update(customers).set({ points: row.points + delta }).where(eq(customers.id, id));
  return { points: row.points + delta };
}

/* -------------------------------------------------------------------------- */
/* Suppliers and purchase orders                                              */
/* -------------------------------------------------------------------------- */

export async function listSuppliers(search?: string) {
  const db = await dbOrThrow();
  const term = search?.trim() ? `%${search.trim()}%` : null;
  const rows = await db
    .select()
    .from(suppliers)
    .where(term ? or(like(suppliers.name, term), like(suppliers.contactName, term), like(suppliers.phone, term)) : undefined)
    .orderBy(desc(suppliers.active), asc(suppliers.name));
  const open = await db
    .select({ supplierId: purchaseOrders.supplierId, count: sql<number>`count(*)`, total: sql<number>`coalesce(sum(total),0)` })
    .from(purchaseOrders)
    .where(inArray(purchaseOrders.status, ["draft", "ordered"]))
    .groupBy(purchaseOrders.supplierId);
  const openMap = new Map(open.map(row => [row.supplierId, row]));
  return rows.map(row => ({
    ...row,
    openPurchaseCount: Number(openMap.get(row.id)?.count ?? 0),
    openPurchaseTotal: Number(openMap.get(row.id)?.total ?? 0),
  }));
}

export async function createSupplier(input: typeof suppliers.$inferInsert) {
  const db = await dbOrThrow();
  const result = await db.insert(suppliers).values(input);
  const [row] = await db.select().from(suppliers).where(eq(suppliers.id, insertId(result))).limit(1);
  return row;
}

export async function updateSupplier(id: number, input: Partial<typeof suppliers.$inferInsert>) {
  const db = await dbOrThrow();
  await db.update(suppliers).set(input).where(eq(suppliers.id, id));
  const [row] = await db.select().from(suppliers).where(eq(suppliers.id, id)).limit(1);
  return row;
}

export async function listPurchaseOrders(input: { status?: string; search?: string } = {}) {
  const db = await dbOrThrow();
  const filters = [];
  if (input.status && input.status !== "all") filters.push(eq(purchaseOrders.status, input.status as "draft"));
  if (input.search?.trim()) {
    const term = `%${input.search.trim()}%`;
    filters.push(or(like(purchaseOrders.orderNo, term), like(suppliers.name, term)));
  }
  const rows = await db
    .select({
      order: purchaseOrders,
      supplierName: suppliers.name,
      supplierPhone: suppliers.phone,
    })
    .from(purchaseOrders)
    .leftJoin(suppliers, eq(purchaseOrders.supplierId, suppliers.id))
    .where(filters.length ? and(...filters) : undefined)
    .orderBy(desc(purchaseOrders.createdAt));
  const ids = rows.map(row => row.order.id);
  const items = ids.length
    ? await db.select().from(purchaseOrderItems).where(inArray(purchaseOrderItems.purchaseOrderId, ids))
    : [];
  return rows.map(row => ({
    ...row.order,
    supplierName: row.supplierName ?? "已刪除供應商",
    supplierPhone: row.supplierPhone,
    items: items.filter(item => item.purchaseOrderId === row.order.id),
  }));
}

export async function getPurchaseOrder(id: number) {
  const db = await dbOrThrow();
  const [row] = await db
    .select({ order: purchaseOrders, supplier: suppliers })
    .from(purchaseOrders)
    .leftJoin(suppliers, eq(purchaseOrders.supplierId, suppliers.id))
    .where(eq(purchaseOrders.id, id))
    .limit(1);
  if (!row) return null;
  const items = await db.select().from(purchaseOrderItems).where(eq(purchaseOrderItems.purchaseOrderId, id));
  return { ...row.order, supplier: row.supplier, items };
}

export async function createPurchaseOrder(input: {
  supplierId: number;
  expectedDate?: string;
  notes?: string;
  staffId?: number;
  items: { productId: number; quantity: number; unitCost: number }[];
}) {
  if (!input.items.length) throw new Error("採購單至少需要一項商品");
  if (input.items.some(item => !Number.isInteger(item.quantity) || item.quantity <= 0)) {
    throw new Error("每項採購數量必須是正整數");
  }
  const db = await dbOrThrow();
  return db.transaction(async tx => {
    const [supplier] = await tx.select().from(suppliers).where(eq(suppliers.id, input.supplierId)).limit(1);
    if (!supplier) throw new Error("找不到供應商");
    const productRows = await tx
      .select()
      .from(products)
      .where(inArray(products.id, input.items.map(item => item.productId)));
    const productMap = new Map(productRows.map(product => [product.id, product]));
    for (const item of input.items) {
      if (!productMap.has(item.productId)) throw new Error("採購單含有不存在的商品");
      if (item.unitCost < 0) throw new Error("進貨成本不可為負數");
    }
    const total = input.items.reduce((sum, item) => sum + item.quantity * item.unitCost, 0);
    const orderNo = await nextNumber(tx, "purchase", "CG");
    const result = await tx.insert(purchaseOrders).values({
      orderNo,
      supplierId: input.supplierId,
      status: "ordered",
      subtotal: total,
      total,
      expectedDate: input.expectedDate || null,
      notes: input.notes?.trim() || null,
      createdBy: input.staffId ?? null,
    });
    const orderId = insertId(result);
    await tx.insert(purchaseOrderItems).values(
      input.items.map(item => ({
        purchaseOrderId: orderId,
        productId: item.productId,
        productName: productMap.get(item.productId)!.variantName
          ? `${productMap.get(item.productId)!.name} · ${productMap.get(item.productId)!.variantName}`
          : productMap.get(item.productId)!.name,
        quantity: item.quantity,
        unitCost: item.unitCost,
        total: item.quantity * item.unitCost,
      }))
    );
    return { id: orderId, orderNo, total };
  });
}

export async function receivePurchaseOrder(id: number, staffId?: number) {
  const db = await dbOrThrow();
  return db.transaction(async tx => {
    const [order] = await tx.select().from(purchaseOrders).where(eq(purchaseOrders.id, id)).for("update");
    if (!order) throw new Error("找不到採購單");
    if (order.status === "received") throw new Error("這張採購單已經收貨");
    if (order.status === "cancelled") throw new Error("已取消的採購單不可收貨");
    const items = await tx.select().from(purchaseOrderItems).where(eq(purchaseOrderItems.purchaseOrderId, id));
    if (!items.length) throw new Error("採購單沒有商品");
    for (const item of items) {
      const [product] = await tx.select().from(products).where(eq(products.id, item.productId)).for("update");
      if (!product) throw new Error(`商品「${item.productName}」已不存在`);
      const after = product.stock + item.quantity;
      await tx.update(products).set({ stock: after, cost: item.unitCost > 0 ? item.unitCost : product.cost }).where(eq(products.id, product.id));
      await tx.insert(stockMovements).values({
        productId: product.id,
        type: "purchase",
        quantity: item.quantity,
        beforeStock: product.stock,
        afterStock: after,
        reference: order.orderNo,
        note: "採購收貨入庫",
        staffId: staffId ?? order.createdBy ?? null,
      });
    }
    await tx.update(purchaseOrders).set({ status: "received", receivedAt: new Date() }).where(eq(purchaseOrders.id, id));
    return { success: true, orderNo: order.orderNo };
  });
}

export async function cancelPurchaseOrder(id: number) {
  const db = await dbOrThrow();
  const [order] = await db.select().from(purchaseOrders).where(eq(purchaseOrders.id, id)).limit(1);
  if (!order) throw new Error("找不到採購單");
  if (order.status === "received") throw new Error("已收貨的採購單不可取消");
  await db.update(purchaseOrders).set({ status: "cancelled" }).where(eq(purchaseOrders.id, id));
  return { success: true };
}

/* -------------------------------------------------------------------------- */
/* Customer preorders                                                         */
/* -------------------------------------------------------------------------- */

export async function listPreorders(input: {
  status?: "all" | "ordered" | "arrived" | "picked_up" | "cancelled";
  search?: string;
  page?: number;
} = {}) {
  const db = await dbOrThrow();
  const filters = [];
  if (input.status && input.status !== "all") filters.push(eq(preorders.status, input.status));
  const term = input.search?.trim();
  if (term) {
    const pattern = `%${term}%`;
    filters.push(or(
      like(preorders.orderNo, pattern),
      like(preorders.customerName, pattern),
      like(preorders.customerPhone, pattern),
      sql`exists (
        select 1 from ${preorderItems}
        where ${preorderItems.preorderId} = ${preorders.id}
          and (${preorderItems.productName} like ${pattern}
            or ${preorderItems.variantName} like ${pattern}
            or ${preorderItems.sku} like ${pattern})
      )`
    ));
  }
  const page = Math.max(0, Math.floor(input.page ?? 0));
  const pageSize = 50;
  const where = filters.length ? and(...filters) : undefined;
  const [countRow] = await db.select({ total: sql<number>`count(*)` }).from(preorders).where(where);
  const total = Number(countRow?.total ?? 0);
  const rows = await db
    .select()
    .from(preorders)
    .where(where)
    .orderBy(desc(preorders.createdAt), desc(preorders.id))
    .limit(pageSize)
    .offset(page * pageSize);
  const ids = rows.map(row => row.id);
  const items = ids.length
    ? await db.select().from(preorderItems).where(inArray(preorderItems.preorderId, ids))
    : [];
  const mapped = rows.map(order => {
    const orderItems = items.filter(item => item.preorderId === order.id);
    return { ...order, balanceDue: order.total - order.deposit, items: orderItems };
  });
  return { rows: mapped, total, page, pageSize, hasMore: (page + 1) * pageSize < total };
}

export async function getPreorder(id: number) {
  const db = await dbOrThrow();
  const [order] = await db.select().from(preorders).where(eq(preorders.id, id)).limit(1);
  if (!order) return null;
  const items = await db.select().from(preorderItems).where(eq(preorderItems.preorderId, id));
  return { ...order, balanceDue: order.total - order.deposit, items };
}

export async function createPreorder(input: {
  customerName: string;
  customerPhone: string;
  expectedDate?: string;
  deposit: number;
  notes?: string;
  staffId?: number;
  items: { productId: number; quantity: number; unitPrice: number }[];
}) {
  if (!input.customerName.trim()) throw new Error("請輸入客人姓名");
  if (input.customerPhone.trim().length < 6) throw new Error("請輸入有效聯絡電話");
  if (!input.items.length) throw new Error("預購單至少需要一項商品");
  if (!Number.isInteger(input.deposit) || input.deposit < 0) throw new Error("訂金必須是 0 或以上的整數");
  if (input.items.some(item => !Number.isInteger(item.quantity) || item.quantity < 1 || !Number.isInteger(item.unitPrice) || item.unitPrice < 0)) {
    throw new Error("商品數量必須為正整數，價格不可為負數");
  }

  const db = await dbOrThrow();
  return db.transaction(async tx => {
    const productRows = await tx.select().from(products).where(inArray(products.id, input.items.map(item => item.productId)));
    const productMap = new Map(productRows.map(product => [product.id, product]));
    const maxAmount = 2_147_483_647;
    const itemSnapshots = input.items.map(item => {
      const product = productMap.get(item.productId);
      if (!product) throw new Error("預購單含有不存在的商品");
      if (!product.active) throw new Error(`商品「${product.name}」已下架，無法新增預購`);
      const lineTotal = item.quantity * item.unitPrice;
      if (!Number.isSafeInteger(lineTotal) || lineTotal > maxAmount) throw new Error("商品金額超出可記錄範圍");
      return {
        productId: product.id,
        productName: product.name,
        variantName: product.variantName,
        sku: product.sku,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        total: lineTotal,
      };
    });
    const total = itemSnapshots.reduce((sum, item) => sum + item.total, 0);
    if (!Number.isSafeInteger(total) || total > maxAmount) throw new Error("預購單總額超出可記錄範圍");
    if (input.deposit > total) throw new Error("訂金不可大於預購單總額");

    const orderNo = await nextNumber(tx, "preorder", "YG");
    const result = await tx.insert(preorders).values({
      orderNo,
      customerName: input.customerName.trim(),
      customerPhone: input.customerPhone.trim(),
      status: "ordered",
      total,
      deposit: input.deposit,
      expectedDate: input.expectedDate || null,
      notes: input.notes?.trim() || null,
      createdBy: input.staffId ?? null,
    });
    const id = insertId(result);
    await tx.insert(preorderItems).values(itemSnapshots.map(item => ({ ...item, preorderId: id })));
    return { id, orderNo, total, deposit: input.deposit, balanceDue: total - input.deposit };
  });
}

export async function updatePreorderStatus(id: number, status: "arrived" | "picked_up" | "cancelled") {
  const db = await dbOrThrow();
  return db.transaction(async tx => {
    const [order] = await tx.select().from(preorders).where(eq(preorders.id, id)).for("update");
    if (!order) throw new Error("找不到預購單");
    if (status === "arrived" && order.status !== "ordered") throw new Error("只有待到貨的預購單可以標記已到貨");
    if (status === "picked_up" && order.status !== "arrived") throw new Error("請先將預購單標記為已到貨待取");
    if (status === "cancelled" && order.status !== "ordered" && order.status !== "arrived") throw new Error("只有未完成的預購單可以取消");

    const now = new Date();
    const changes: Partial<typeof preorders.$inferInsert> = { status };
    if (status === "arrived") changes.arrivedAt = now;
    if (status === "picked_up") changes.pickedUpAt = now;
    if (status === "cancelled") changes.cancelledAt = now;
    await tx.update(preorders).set(changes).where(eq(preorders.id, id));
    return { success: true, orderNo: order.orderNo, status };
  });
}

/* -------------------------------------------------------------------------- */
/* Shifts                                                                     */
/* -------------------------------------------------------------------------- */

export async function shiftTotals(shiftId: number) {
  const db = await dbOrThrow();
  const [salesAgg] = await db
    .select({
      count: sql<number>`count(*)`,
      total: sql<number>`coalesce(sum(${sales.total}),0)`,
      cash: sql<number>`coalesce(sum(case when ${sales.paymentMethod} = 'cash' then ${sales.total} else 0 end),0)`,
    })
    .from(sales)
    .where(and(eq(sales.shiftId, shiftId), sql`${sales.status} <> 'void'`));
  const [refundAgg] = await db
    .select({
      total: sql<number>`coalesce(sum(${saleReturns.total}),0)`,
      cash: sql<number>`coalesce(sum(case when ${saleReturns.refundMethod} = 'cash' then ${saleReturns.total} else 0 end),0)`,
    })
    .from(saleReturns)
    .innerJoin(sales, eq(saleReturns.saleId, sales.id))
    .where(eq(sales.shiftId, shiftId));
  return {
    ordersCount: Number(salesAgg?.count ?? 0),
    totalSales: Number(salesAgg?.total ?? 0) - Number(refundAgg?.total ?? 0),
    cashSales: Number(salesAgg?.cash ?? 0) - Number(refundAgg?.cash ?? 0),
    refundsTotal: Number(refundAgg?.total ?? 0),
    cashRefunds: Number(refundAgg?.cash ?? 0),
  };
}

export async function getCurrentShift(staffId?: number) {
  const db = await dbOrThrow();
  const filters = [eq(shifts.status, "open")];
  if (staffId !== undefined) filters.push(eq(shifts.staffId, staffId));
  const [row] = await db
    .select({ shift: shifts, staffName: staff.name, staffColor: staff.color })
    .from(shifts)
    .leftJoin(staff, eq(shifts.staffId, staff.id))
    .where(and(...filters))
    .orderBy(desc(shifts.openedAt))
    .limit(1);
  if (!row) return null;
  const totals = await shiftTotals(row.shift.id);
  return {
    ...row.shift,
    staffName: row.staffName ?? "未指定店員",
    staffColor: row.staffColor ?? "#214E3B",
    ...totals,
    expectedCash: row.shift.openingFloat + totals.cashSales,
  };
}

export async function openShift(input: { staffId?: number; openingFloat: number; note?: string }) {
  if (!Number.isInteger(input.openingFloat) || input.openingFloat < 0) throw new Error("零用金必須是 0 以上的整數");
  const db = await dbOrThrow();
  return db.transaction(async tx => {
    const [existing] = await tx.select().from(shifts).where(eq(shifts.status, "open")).limit(1);
    if (existing) throw new Error("目前已有進行中的班次，請先關班");
    const result = await tx.insert(shifts).values({
      staffId: input.staffId ?? null,
      openingFloat: input.openingFloat,
      status: "open",
      note: input.note?.trim() || null,
    });
    return { id: insertId(result) };
  });
}

export async function closeShift(input: { shiftId: number; actualCash: number; note?: string; staffId?: number; restrictToStaff?: boolean }) {
  if (!Number.isInteger(input.actualCash) || input.actualCash < 0) throw new Error("實點現金必須是 0 以上的整數");
  const db = await dbOrThrow();
  return db.transaction(async tx => {
    const [shift] = await tx.select().from(shifts).where(eq(shifts.id, input.shiftId)).for("update");
    if (!shift) throw new Error("找不到班次");
    if (input.restrictToStaff && shift.staffId !== input.staffId) throw new Error("只能關閉自己開立的班次");
    if (shift.status !== "open") throw new Error("這個班次已經關閉");
    const totals = await shiftTotals(shift.id);
    const expectedCash = shift.openingFloat + totals.cashSales;
    const difference = input.actualCash - expectedCash;
    await tx
      .update(shifts)
      .set({
        closingFloat: input.actualCash,
        actualCash: input.actualCash,
        expectedCash,
        difference,
        totalSales: totals.totalSales,
        cashSales: totals.cashSales,
        ordersCount: totals.ordersCount,
        status: "closed",
        closedAt: new Date(),
        note: input.note?.trim() || shift.note,
      })
      .where(eq(shifts.id, shift.id));
    return { expectedCash, actualCash: input.actualCash, difference };
  });
}

export async function listShifts(limit = 30, staffId?: number) {
  const db = await dbOrThrow();
  const filter = staffId === undefined ? undefined : eq(shifts.staffId, staffId);
  const rows = await db
    .select({ shift: shifts, staffName: staff.name })
    .from(shifts)
    .leftJoin(staff, eq(shifts.staffId, staff.id))
    .where(filter)
    .orderBy(desc(shifts.openedAt))
    .limit(limit);
  return rows.map(row => ({ ...row.shift, staffName: row.staffName ?? "未指定店員" }));
}

/* -------------------------------------------------------------------------- */
/* Sales                                                                      */
/* -------------------------------------------------------------------------- */

export async function listSales(input: {
  search?: string;
  start?: string;
  end?: string;
  paymentMethod?: string;
  status?: string;
  limit?: number;
  offset?: number;
}) {
  const db = await dbOrThrow();
  const filters = [];
  if (input.start || input.end) {
    const { from, to } = rangeFromDates(input.start, input.end);
    filters.push(and(gte(sales.createdAt, from), lte(sales.createdAt, to)));
  }
  if (input.search?.trim()) {
    const term = `%${input.search.trim()}%`;
    filters.push(or(like(sales.saleNo, term), like(customers.name, term), like(customers.phone, term)));
  }
  if (input.paymentMethod && input.paymentMethod !== "all") {
    filters.push(eq(sales.paymentMethod, input.paymentMethod as "cash"));
  }
  if (input.status && input.status !== "all") {
    filters.push(eq(sales.status, input.status as "completed"));
  }
  const limit = Math.min(input.limit ?? 50, 200);
  const rows = await db
    .select({ sale: sales, customerName: customers.name, customerPhone: customers.phone, staffName: staff.name })
    .from(sales)
    .leftJoin(customers, eq(sales.customerId, customers.id))
    .leftJoin(staff, eq(sales.staffId, staff.id))
    .where(filters.length ? and(...filters) : undefined)
    .orderBy(desc(sales.createdAt))
    .limit(limit)
    .offset(input.offset ?? 0);
  const ids = rows.map(row => row.sale.id);
  const items = ids.length
    ? await db
        .select({
          saleId: saleItems.saleId,
          count: sql<number>`count(*)`,
          quantity: sql<number>`coalesce(sum(${saleItems.quantity}),0)`,
        })
        .from(saleItems)
        .where(inArray(saleItems.saleId, ids))
        .groupBy(saleItems.saleId)
    : [];
  const refunds = ids.length
    ? await db
        .select({ saleId: saleReturns.saleId, total: sql<number>`coalesce(sum(${saleReturns.total}),0)` })
        .from(saleReturns)
        .where(inArray(saleReturns.saleId, ids))
        .groupBy(saleReturns.saleId)
    : [];
  const itemMap = new Map(items.map(item => [item.saleId, item]));
  const refundMap = new Map(refunds.map(refund => [refund.saleId, Number(refund.total)]));
  return rows.map(row => ({
    ...row.sale,
    customerName: row.customerName,
    customerPhone: row.customerPhone,
    staffName: row.staffName ?? "店員",
    itemCount: Number(itemMap.get(row.sale.id)?.count ?? 0),
    itemQuantity: Number(itemMap.get(row.sale.id)?.quantity ?? 0),
    refundTotal: refundMap.get(row.sale.id) ?? 0,
  }));
}

export async function getSale(id: number) {
  const db = await dbOrThrow();
  const [row] = await db
    .select({ sale: sales, customer: customers, staffName: staff.name })
    .from(sales)
    .leftJoin(customers, eq(sales.customerId, customers.id))
    .leftJoin(staff, eq(sales.staffId, staff.id))
    .where(eq(sales.id, id))
    .limit(1);
  if (!row) return null;
  const items = await db.select().from(saleItems).where(eq(saleItems.saleId, id)).orderBy(asc(saleItems.id));
  const returns = await db.select().from(saleReturns).where(eq(saleReturns.saleId, id)).orderBy(desc(saleReturns.createdAt));
  const returnIds = returns.map(item => item.id);
  const returnItems = returnIds.length
    ? await db.select().from(saleReturnItems).where(inArray(saleReturnItems.returnId, returnIds))
    : [];
  return {
    ...row.sale,
    customer: row.customer ? withTier(row.customer) : null,
    staffName: row.staffName ?? "店員",
    items,
    returns: returns.map(item => ({ ...item, items: returnItems.filter(line => line.returnId === item.id) })),
  };
}

export type CheckoutItemInput = { productId: number; quantity: number; discountAmount?: number };
export type CheckoutExchangeDifferenceInput = { description: string; amount: number };

export async function createSale(input: {
  items: CheckoutItemInput[];
  exchangeDifferences?: CheckoutExchangeDifferenceInput[];
  customerId?: number | null;
  staffId?: number | null;
  discountAmount?: number;
  pointsToRedeem?: number;
  paymentMethod: "cash" | "linepay" | "transfer";
  cashReceived?: number;
  note?: string;
}) {
  if (!input.items.length && !input.exchangeDifferences?.length) throw new Error("購物車是空的");
  const db = await dbOrThrow();
  return db.transaction(async tx => {
    const settings = await getSettings();
    const [openShift] = await tx.select().from(shifts).where(eq(shifts.status, "open")).orderBy(desc(shifts.openedAt)).limit(1);
    if (!openShift) throw new Error("目前沒有開班，請先到「現金班次」開班再結帳");

    const ids = [...new Set(input.items.map(item => item.productId))].sort((left, right) => left - right);
    const productRows = ids.length
      ? await tx.select().from(products).where(inArray(products.id, ids)).orderBy(asc(products.id)).for("update")
      : [];
    const productMap = new Map(productRows.map(product => [product.id, product]));
    let subtotal = 0;
    let itemDiscountTotal = 0;
    let costTotal = 0;
    const normalized = input.items.map(item => {
      const product = productMap.get(item.productId);
      if (!product) throw new Error("購物車含有不存在的商品");
      if (!product.active) throw new Error(`「${product.name}」目前未上架`);
      if (!Number.isInteger(item.quantity) || item.quantity <= 0) throw new Error("商品數量必須是正整數");
      if (item.quantity > product.stock && !settings.allowNegativeStock) {
        throw new Error(`「${product.name}」庫存不足，只剩 ${product.stock} ${product.unit}`);
      }
      const gross = product.price * item.quantity;
      const discount = Math.max(0, Math.min(Number(item.discountAmount ?? 0), gross));
      subtotal += gross;
      itemDiscountTotal += discount;
      costTotal += product.cost * item.quantity;
      return { product, quantity: item.quantity, discount, gross, lineTotal: gross - discount };
    });

    const exchangeDifferences = (input.exchangeDifferences ?? []).map(item => {
      const description = String(item.description ?? "").trim();
      const amount = Number(item.amount);
      if (!description || description.length > 120) throw new Error("請填寫 120 字以內的換入商品說明");
      if (!Number.isInteger(amount) || amount <= 0) throw new Error("補差額必須是大於 0 的整數");
      return { description, amount };
    });
    const discountableSubtotal = subtotal;
    subtotal += exchangeDifferences.reduce((sum, item) => sum + item.amount, 0);

    const orderDiscount = Math.max(0, Math.min(Number(input.discountAmount ?? 0), discountableSubtotal - itemDiscountTotal));
    let customer = null;
    if (input.customerId) {
      [customer] = await tx.select().from(customers).where(eq(customers.id, input.customerId)).for("update");
      if (!customer) throw new Error("找不到會員");
    }
    let pointsToRedeem = Math.max(0, Math.floor(Number(input.pointsToRedeem ?? 0)));
    if (pointsToRedeem > 0) {
      if (!customer) throw new Error("使用點數折抵前請先選擇會員");
      pointsToRedeem = Math.min(pointsToRedeem, customer.points);
    }
    const pointsDiscount = pointsToRedeem * settings.pointsValue;
    const beforePoints = subtotal - itemDiscountTotal - orderDiscount;
    if (pointsDiscount > discountableSubtotal - itemDiscountTotal - orderDiscount) throw new Error("點數折抵不可折抵換貨補差額或超過商品應付金額");
    const total = beforePoints - pointsDiscount;
    if (total < 0) throw new Error("折扣後金額不可為負數");
    const paymentFeeRateBps = input.paymentMethod === "linepay" ? settings.linePayFeeRateBps : 0;
    const paymentFee = Math.round((total * paymentFeeRateBps) / 10000);
    const taxAmount = Math.round(total - total / (1 + settings.taxRate / 100));
    const pointsEarned = customer ? Math.floor(total / Math.max(1, settings.pointsRate)) : 0;
    let cashReceived = Number(input.cashReceived ?? 0);
    if (input.paymentMethod === "cash") {
      if (!Number.isInteger(cashReceived) || cashReceived < total) throw new Error("實收現金不足");
    } else {
      cashReceived = total;
    }
    const changeDue = input.paymentMethod === "cash" ? cashReceived - total : 0;

    const saleNo = await nextNumber(tx, "sale", "XS");
    const result = await tx.insert(sales).values({
      saleNo,
      customerId: input.customerId ?? null,
      staffId: input.staffId ?? null,
      shiftId: openShift.id,
      subtotal,
      discountAmount: itemDiscountTotal + orderDiscount,
      pointsDiscount,
      pointsEarned,
      taxAmount,
      total,
      costTotal,
      paymentFee,
      paymentFeeRateBps,
      paymentMethod: input.paymentMethod,
      cashReceived,
      changeDue,
      status: "completed",
      note: input.note?.trim() || null,
    });
    const saleId = insertId(result);

    for (const line of normalized) {
      await tx.insert(saleItems).values({
        saleId,
        productId: line.product.id,
        salesType: line.product.salesType,
        productName: line.product.variantName ? `${line.product.name} · ${line.product.variantName}` : line.product.name,
        sku: line.product.sku,
        quantity: line.quantity,
        returnedQty: 0,
        unitPrice: line.product.price,
        unitCost: line.product.cost,
        discountAmount: line.discount,
        lineTotal: line.lineTotal,
      });
      const after = line.product.stock - line.quantity;
      await tx.update(products).set({ stock: after }).where(eq(products.id, line.product.id));
      await tx.insert(stockMovements).values({
        productId: line.product.id,
        type: "sale",
        quantity: -line.quantity,
        beforeStock: line.product.stock,
        afterStock: after,
        reference: saleNo,
        note: "銷售出庫",
        staffId: input.staffId ?? null,
      });
    }

    for (const difference of exchangeDifferences) {
      await tx.insert(saleItems).values({
        saleId,
        productId: null,
        salesType: "supply",
        productName: `換貨補差額：${difference.description}`,
        sku: "EXCHANGE-DIFF",
        quantity: 1,
        returnedQty: 0,
        unitPrice: difference.amount,
        unitCost: 0,
        discountAmount: 0,
        lineTotal: difference.amount,
      });
    }

    if (customer) {
      const newPoints = Math.max(0, customer.points - pointsToRedeem + pointsEarned);
      await tx
        .update(customers)
        .set({
          points: newPoints,
          totalSpent: customer.totalSpent + total,
          visitCount: customer.visitCount + 1,
          lastVisitAt: new Date(),
        })
        .where(eq(customers.id, customer.id));
    }

    await tx
      .update(shifts)
      .set({
        totalSales: sql`${shifts.totalSales} + ${total}`,
        cashSales: sql`${shifts.cashSales} + ${input.paymentMethod === "cash" ? total : 0}`,
        ordersCount: sql`${shifts.ordersCount} + 1`,
      })
      .where(eq(shifts.id, openShift.id));

    return {
      id: saleId,
      saleNo,
      total,
      subtotal,
      discountAmount: itemDiscountTotal + orderDiscount,
      pointsDiscount,
      pointsEarned,
      taxAmount,
      cashReceived,
      changeDue,
      paymentMethod: input.paymentMethod,
      customerName: customer?.name ?? null,
      items: [
        ...normalized.map(line => ({
          name: line.product.name,
          quantity: line.quantity,
          unitPrice: line.product.price,
          discountAmount: line.discount,
          lineTotal: line.lineTotal,
        })),
        ...exchangeDifferences.map(difference => ({
          name: `換貨補差額：${difference.description}`,
          quantity: 1,
          unitPrice: difference.amount,
          discountAmount: 0,
          lineTotal: difference.amount,
        })),
      ],
    };
  });
}

export async function createReturn(input: {
  saleId: number;
  items: { saleItemId: number; quantity: number; restock?: boolean }[];
  refundMethod: "cash" | "card" | "linepay" | "transfer" | "store_credit";
  reason?: string;
  staffId?: number | null;
}) {
  const requested = input.items.filter(item => item.quantity > 0);
  if (!requested.length) throw new Error("請選擇至少一項退貨商品");
  const db = await dbOrThrow();
  return db.transaction(async tx => {
    const [sale] = await tx.select().from(sales).where(eq(sales.id, input.saleId)).for("update");
    if (!sale) throw new Error("找不到交易");
    if (sale.status === "refunded" || sale.status === "void") throw new Error("這筆交易已全額退貨");
    const saleLines = await tx.select().from(saleItems).where(eq(saleItems.saleId, sale.id));
    const lineMap = new Map(saleLines.map(line => [line.id, line]));
    let refundTotal = 0;
    const normalized: { line: typeof saleItems.$inferSelect; quantity: number; total: number; restock: boolean }[] = [];
    for (const item of requested) {
      const line = lineMap.get(item.saleItemId);
      if (!line) throw new Error("退貨商品不屬於這筆交易");
      if (!Number.isInteger(item.quantity) || item.quantity <= 0) throw new Error("退貨數量必須是正整數");
      const remaining = line.quantity - line.returnedQty;
      if (item.quantity > remaining) throw new Error(`「${line.productName}」最多只能再退 ${remaining} 件`);
      const lineRefund = Math.round((line.lineTotal * item.quantity) / line.quantity);
      refundTotal += lineRefund;
      normalized.push({ line, quantity: item.quantity, total: lineRefund, restock: item.restock ?? true });
    }
    if (refundTotal > sale.total) refundTotal = sale.total;

    const returnNo = await nextNumber(tx, "return", "TH");
    const result = await tx.insert(saleReturns).values({
      returnNo,
      saleId: sale.id,
      staffId: input.staffId ?? null,
      total: refundTotal,
      refundMethod: input.refundMethod,
      reason: input.reason?.trim() || null,
    });
    const returnId = insertId(result);

    for (const item of normalized) {
      await tx.insert(saleReturnItems).values({
        returnId,
        saleItemId: item.line.id,
        productId: item.line.productId,
        quantity: item.quantity,
        unitPrice: item.line.unitPrice,
        total: item.total,
        restock: item.restock,
      });
      await tx.update(saleItems).set({ returnedQty: item.line.returnedQty + item.quantity }).where(eq(saleItems.id, item.line.id));
      if (item.line.productId && item.restock) {
        const [product] = await tx.select().from(products).where(eq(products.id, item.line.productId)).for("update");
        if (product) {
          const after = product.stock + item.quantity;
          await tx.update(products).set({ stock: after }).where(eq(products.id, product.id));
          await tx.insert(stockMovements).values({
            productId: product.id,
            type: "return",
            quantity: item.quantity,
            beforeStock: product.stock,
            afterStock: after,
            reference: returnNo,
            note: `退貨回補：${sale.saleNo}`,
            staffId: input.staffId ?? null,
          });
        }
      }
    }

    const refundedQty = normalized.reduce((sum, item) => sum + item.quantity, 0);
    const totalQty = saleLines.reduce((sum, line) => sum + line.quantity, 0);
    const allReturned = saleLines.every(line => {
      const change = normalized.find(item => item.line.id === line.id)?.quantity ?? 0;
      return line.returnedQty + change >= line.quantity;
    });
    await tx.update(sales).set({ status: allReturned ? "refunded" : "partially_refunded" }).where(eq(sales.id, sale.id));

    if (sale.customerId) {
      const [customer] = await tx.select().from(customers).where(eq(customers.id, sale.customerId)).for("update");
      if (customer) {
        const ratio = totalQty > 0 ? refundedQty / totalQty : 0;
        const earnedReversal = Math.round(sale.pointsEarned * ratio);
        const redeemedReturn = Math.round(sale.pointsDiscount * (refundTotal / Math.max(1, sale.total)));
        const newPoints = Math.max(0, customer.points - earnedReversal + redeemedReturn);
        await tx
          .update(customers)
          .set({
            points: newPoints,
            totalSpent: Math.max(0, customer.totalSpent - refundTotal),
          })
          .where(eq(customers.id, customer.id));
      }
    }

    return { returnNo, total: refundTotal, allReturned };
  });
}

export async function voidSale(input: { saleId: number; reason: string; confirmUnpaid: true; staffId?: number }) {
  const reason = input.reason.trim().replace(/[\r\n]+/g, " ");
  if (!reason) throw new Error("請填寫作廢原因");
  if (reason.length > 1000) throw new Error("作廢原因不可超過 1000 字");
  if (input.confirmUnpaid !== true) throw new Error("請確認這筆交易尚未實際收款");

  const db = await dbOrThrow();
  return db.transaction(async tx => {
    const [sale] = await tx.select().from(sales).where(eq(sales.id, input.saleId)).for("update");
    if (!sale) throw new Error("找不到這筆交易");
    if (sale.status !== "completed") throw new Error("只有未退貨的已完成交易可以作廢；已退貨或已作廢交易不可再次作廢");

    const [existingReturn] = await tx.select({ id: saleReturns.id }).from(saleReturns).where(eq(saleReturns.saleId, sale.id)).limit(1);
    if (existingReturn) throw new Error("這筆交易已有退貨紀錄，請使用退貨退款流程處理");

    const lines = await tx.select().from(saleItems).where(eq(saleItems.saleId, sale.id)).orderBy(asc(saleItems.id));
    if (lines.some(line => line.returnedQty > 0)) throw new Error("這筆交易已有退貨數量，無法作廢");

    const voidedAt = new Date();
    const auditNote = `作廢原因：${reason}\n作廢時間：${voidedAt.toISOString()}\n作廢店員 ID：${input.staffId ?? sale.staffId ?? "未指定"}`;
    await tx.update(sales).set({ status: "void", note: sale.note ? `${sale.note}\n\n${auditNote}` : auditNote }).where(eq(sales.id, sale.id));

    let restockedItems = 0;
    const stockLines = lines.filter(line => line.productId != null).sort((left, right) => left.productId! - right.productId!);
    for (const line of stockLines) {
      const [product] = await tx.select().from(products).where(eq(products.id, line.productId!)).for("update");
      if (!product) throw new Error(`找不到交易商品「${line.productName}」，已停止作廢以避免庫存帳不一致`);
      const quantity = line.quantity - line.returnedQty;
      if (quantity <= 0) continue;
      const afterStock = product.stock + quantity;
      await tx.update(products).set({ stock: afterStock }).where(eq(products.id, product.id));
      await tx.insert(stockMovements).values({
        productId: product.id,
        type: "adjustment",
        quantity,
        beforeStock: product.stock,
        afterStock,
        reference: sale.saleNo,
        note: `作廢交易回補庫存。原因：${reason}`,
        staffId: input.staffId ?? sale.staffId ?? null,
      });
      restockedItems += quantity;
    }

    let pointsRestored = 0;
    let pointsRemoved = 0;
    if (sale.customerId) {
      const [customer] = await tx.select().from(customers).where(eq(customers.id, sale.customerId)).for("update");
      if (customer) {
        const settings = await getSettings();
        pointsRestored = sale.pointsDiscount > 0 ? Math.round(sale.pointsDiscount / Math.max(1, settings.pointsValue)) : 0;
        pointsRemoved = Math.min(customer.points, sale.pointsEarned);
        const [lastSale] = await tx
          .select({ createdAt: sales.createdAt })
          .from(sales)
          .where(and(eq(sales.customerId, customer.id), sql`${sales.status} <> 'void'`))
          .orderBy(desc(sales.createdAt), desc(sales.id))
          .limit(1);
        await tx
          .update(customers)
          .set({
            points: customer.points - pointsRemoved + pointsRestored,
            totalSpent: Math.max(0, customer.totalSpent - sale.total),
            visitCount: Math.max(0, customer.visitCount - 1),
            lastVisitAt: lastSale?.createdAt ?? null,
          })
          .where(eq(customers.id, customer.id));
      }
    }

    if (sale.shiftId != null) {
      const [shift] = await tx.select().from(shifts).where(eq(shifts.id, sale.shiftId)).for("update");
      if (shift) {
        const [salesAgg] = await tx
          .select({
            count: sql<number>`count(*)`,
            total: sql<number>`coalesce(sum(${sales.total}),0)`,
            cash: sql<number>`coalesce(sum(case when ${sales.paymentMethod} = 'cash' then ${sales.total} else 0 end),0)`,
          })
          .from(sales)
          .where(and(eq(sales.shiftId, shift.id), sql`${sales.status} <> 'void'`));
        const [refundAgg] = await tx
          .select({
            total: sql<number>`coalesce(sum(${saleReturns.total}),0)`,
            cash: sql<number>`coalesce(sum(case when ${saleReturns.refundMethod} = 'cash' then ${saleReturns.total} else 0 end),0)`,
          })
          .from(saleReturns)
          .innerJoin(sales, eq(saleReturns.saleId, sales.id))
          .where(eq(sales.shiftId, shift.id));
        const totalSales = Number(salesAgg?.total ?? 0) - Number(refundAgg?.total ?? 0);
        const cashSales = Number(salesAgg?.cash ?? 0) - Number(refundAgg?.cash ?? 0);
        const shiftChanges: Partial<typeof shifts.$inferInsert> = {
          totalSales,
          cashSales,
          ordersCount: Number(salesAgg?.count ?? 0),
        };
        if (shift.status === "closed") {
          const expectedCash = shift.openingFloat + cashSales;
          shiftChanges.expectedCash = expectedCash;
          shiftChanges.difference = (shift.actualCash ?? shift.closingFloat ?? 0) - expectedCash;
        }
        await tx.update(shifts).set(shiftChanges).where(eq(shifts.id, shift.id));
      }
    }

    return { success: true, saleNo: sale.saleNo, restockedItems, pointsRestored, pointsRemoved };
  });
}

export async function deleteUnpaidSale(input: { saleId: number; reason: string; confirmUnpaid: true; staffId?: number }) {
  const reason = input.reason.trim().replace(/[\r\n]+/g, " ");
  if (!reason) throw new Error("請填寫刪除原因");
  if (reason.length > 1000) throw new Error("刪除原因不可超過 1000 字");
  if (input.confirmUnpaid !== true) throw new Error("請確認這是未收款／測試交易");

  const db = await dbOrThrow();
  return db.transaction(async tx => {
    const [sale] = await tx.select().from(sales).where(eq(sales.id, input.saleId)).for("update");
    if (!sale) throw new Error("找不到這筆交易，可能已被刪除");
    const alreadyVoided = sale.status === "void";
    if (sale.status !== "completed" && !alreadyVoided) {
      throw new Error("只可永久刪除未退貨的已完成測試單或已作廢測試單");
    }
    const hasVoidAudit = sale.note != null && /(?:^|\n\n)作廢原因：[^\r\n]+\n作廢時間：\d{4}-\d{2}-\d{2}T[^\r\n]+\n作廢店員 ID：(?:\d+|未指定)$/.test(sale.note);
    if (alreadyVoided && !hasVoidAudit) {
      throw new Error("這筆作廢交易沒有本系統的未收款確認紀錄，無法永久刪除");
    }

    const [existingReturn] = await tx.select({ id: saleReturns.id }).from(saleReturns).where(eq(saleReturns.saleId, sale.id)).limit(1);
    if (existingReturn) throw new Error("已有退貨紀錄的交易不可永久刪除，請保留單據與退款紀錄");

    const lines = await tx.select().from(saleItems).where(eq(saleItems.saleId, sale.id)).orderBy(asc(saleItems.id));
    if (lines.some(line => line.returnedQty > 0)) throw new Error("已有退貨數量的交易不可永久刪除");
    if (lines.length) {
      const [orphanReturnItem] = await tx
        .select({ id: saleReturnItems.id })
        .from(saleReturnItems)
        .where(inArray(saleReturnItems.saleItemId, lines.map(line => line.id)))
        .limit(1);
      if (orphanReturnItem) throw new Error("交易商品仍有退貨明細參照，已停止刪除以保護退貨紀錄");
    }

    let restockedItems = 0;
    if (!alreadyVoided) {
      const stockLines = lines.filter(line => line.productId != null).sort((left, right) => left.productId! - right.productId!);
      for (const line of stockLines) {
        const [product] = await tx.select().from(products).where(eq(products.id, line.productId!)).for("update");
        if (!product) throw new Error(`找不到交易商品「${line.productName}」，已停止刪除以避免庫存帳不一致`);
        const quantity = line.quantity - line.returnedQty;
        if (quantity <= 0) continue;
        const afterStock = product.stock + quantity;
        await tx.update(products).set({ stock: afterStock }).where(eq(products.id, product.id));
        await tx.insert(stockMovements).values({
          productId: product.id,
          type: "adjustment",
          quantity,
          beforeStock: product.stock,
          afterStock,
          reference: sale.saleNo,
          note: `未收款／測試交易永久刪除，回補庫存。原因：${reason}`,
          staffId: input.staffId ?? sale.staffId ?? null,
        });
        restockedItems += quantity;
      }
    }

    const customer = !alreadyVoided && sale.customerId
      ? (await tx.select().from(customers).where(eq(customers.id, sale.customerId)).for("update"))[0]
      : undefined;
    await tx.delete(saleItems).where(eq(saleItems.saleId, sale.id));
    await tx.delete(sales).where(eq(sales.id, sale.id));

    let pointsRestored = 0;
    let pointsRemoved = 0;
    if (customer) {
      const settings = await getSettings();
      pointsRestored = sale.pointsDiscount > 0 ? Math.round(sale.pointsDiscount / Math.max(1, settings.pointsValue)) : 0;
      pointsRemoved = Math.min(customer.points, sale.pointsEarned);
      const [lastSale] = await tx
        .select({ createdAt: sales.createdAt })
        .from(sales)
        .where(and(eq(sales.customerId, customer.id), sql`${sales.status} <> 'void'`))
        .orderBy(desc(sales.createdAt), desc(sales.id))
        .limit(1);
      await tx
        .update(customers)
        .set({
          points: customer.points - pointsRemoved + pointsRestored,
          totalSpent: Math.max(0, customer.totalSpent - sale.total),
          visitCount: Math.max(0, customer.visitCount - 1),
          lastVisitAt: lastSale?.createdAt ?? null,
        })
        .where(eq(customers.id, customer.id));
    }

    if (sale.shiftId != null) {
      const [shift] = await tx.select().from(shifts).where(eq(shifts.id, sale.shiftId)).for("update");
      if (shift) {
        const [salesAgg] = await tx
          .select({
            count: sql<number>`count(*)`,
            total: sql<number>`coalesce(sum(${sales.total}),0)`,
            cash: sql<number>`coalesce(sum(case when ${sales.paymentMethod} = 'cash' then ${sales.total} else 0 end),0)`,
          })
          .from(sales)
          .where(and(eq(sales.shiftId, shift.id), sql`${sales.status} <> 'void'`));
        const [refundAgg] = await tx
          .select({
            total: sql<number>`coalesce(sum(${saleReturns.total}),0)`,
            cash: sql<number>`coalesce(sum(case when ${saleReturns.refundMethod} = 'cash' then ${saleReturns.total} else 0 end),0)`,
          })
          .from(saleReturns)
          .innerJoin(sales, eq(saleReturns.saleId, sales.id))
          .where(eq(sales.shiftId, shift.id));
        const totalSales = Number(salesAgg?.total ?? 0) - Number(refundAgg?.total ?? 0);
        const cashSales = Number(salesAgg?.cash ?? 0) - Number(refundAgg?.cash ?? 0);
        const shiftChanges: Partial<typeof shifts.$inferInsert> = {
          totalSales,
          cashSales,
          ordersCount: Number(salesAgg?.count ?? 0),
        };
        if (shift.status === "closed") {
          const expectedCash = shift.openingFloat + cashSales;
          shiftChanges.expectedCash = expectedCash;
          shiftChanges.difference = (shift.actualCash ?? shift.closingFloat ?? 0) - expectedCash;
        }
        await tx.update(shifts).set(shiftChanges).where(eq(shifts.id, shift.id));
      }
    }

    return { success: true, saleNo: sale.saleNo, alreadyVoided, restockedItems, pointsRestored, pointsRemoved };
  });
}

/* -------------------------------------------------------------------------- */
/* Dashboard and reports                                                      */
/* -------------------------------------------------------------------------- */

function splitSaleRevenue(
  sale: { discountAmount: number; pointsDiscount: number },
  lines: { salesType: "supply" | "live_animal"; lineTotal: number; discountAmount: number }[]
) {
  const supplyGross = lines.filter(line => line.salesType === "supply").reduce((sum, line) => sum + line.lineTotal, 0);
  const liveGross = lines.filter(line => line.salesType === "live_animal").reduce((sum, line) => sum + line.lineTotal, 0);
  const itemDiscounts = lines.reduce((sum, line) => sum + line.discountAmount, 0);
  const sharedDiscount = Math.max(0, sale.discountAmount - itemDiscounts + sale.pointsDiscount);
  const beforeSharedDiscount = supplyGross + liveGross;
  const liveDiscount = beforeSharedDiscount > 0 ? Math.round((sharedDiscount * liveGross) / beforeSharedDiscount) : 0;
  return {
    supply: supplyGross - (sharedDiscount - liveDiscount),
    liveAnimal: liveGross - liveDiscount,
  };
}

export async function getDashboard() {
  const db = await dbOrThrow();
  const today = taipeiDateString();
  const { from, to } = rangeFromDates(today, today);
  const [settings, currentShift, productRows] = await Promise.all([getSettings(), getCurrentShift(), db.select().from(products)]);
  const todaySales = await db
    .select({ sale: sales, customerName: customers.name, staffName: staff.name })
    .from(sales)
    .leftJoin(customers, eq(sales.customerId, customers.id))
    .leftJoin(staff, eq(sales.staffId, staff.id))
    .where(and(gte(sales.createdAt, from), lte(sales.createdAt, to), sql`${sales.status} <> 'void'`))
    .orderBy(desc(sales.createdAt));
  const todayReturns = await db
    .select({ id: saleReturns.id, total: saleReturns.total })
    .from(saleReturns)
    .where(and(gte(saleReturns.createdAt, from), lte(saleReturns.createdAt, to)));
  const gross = todaySales.reduce((sum, row) => sum + row.sale.total, 0);
  const refunds = todayReturns.reduce((sum, row) => sum + row.total, 0);
  const revenue = gross - refunds;
  const cost = todaySales.reduce((sum, row) => sum + row.sale.costTotal, 0);
  const orders = todaySales.length;
  const averageTicket = orders ? Math.round(revenue / orders) : 0;

  const weekStart = new Date(from);
  weekStart.setDate(weekStart.getDate() - 6);
  const weekSales = await db
    .select({ total: sales.total, createdAt: sales.createdAt })
    .from(sales)
    .where(and(gte(sales.createdAt, weekStart), lte(sales.createdAt, to), sql`${sales.status} <> 'void'`));
  const weekReturns = await db
    .select({ total: saleReturns.total, createdAt: saleReturns.createdAt })
    .from(saleReturns)
    .where(and(gte(saleReturns.createdAt, weekStart), lte(saleReturns.createdAt, to)));
  const trend = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(from);
    day.setDate(day.getDate() - (6 - index));
    const key = taipeiDateString(day);
    const label = new Intl.DateTimeFormat("zh-TW", { timeZone: TAIWAN_TIME_ZONE, month: "numeric", day: "numeric" }).format(day);
    const dayRevenue =
      weekSales.filter(row => taipeiDateString(row.createdAt) === key).reduce((sum, row) => sum + row.total, 0) -
      weekReturns.filter(row => taipeiDateString(row.createdAt) === key).reduce((sum, row) => sum + row.total, 0);
    return { date: key, label, revenue: Math.max(0, dayRevenue) };
  });

  const paymentMap = new Map<string, number>();
  for (const row of todaySales) {
    paymentMap.set(row.sale.paymentMethod, (paymentMap.get(row.sale.paymentMethod) ?? 0) + row.sale.total);
  }

  const todayItems = todaySales.length
    ? await db
        .select({ saleId: saleItems.saleId, salesType: saleItems.salesType, productId: saleItems.productId, productName: saleItems.productName, quantity: saleItems.quantity, lineTotal: saleItems.lineTotal, discountAmount: saleItems.discountAmount })
        .from(saleItems)
        .where(inArray(saleItems.saleId, todaySales.map(row => row.sale.id)))
    : [];
  const todayReturnItems = todayReturns.length
    ? await db
        .select({ salesType: saleItems.salesType, total: saleReturnItems.total })
        .from(saleReturnItems)
        .innerJoin(saleItems, eq(saleReturnItems.saleItemId, saleItems.id))
        .where(inArray(saleReturnItems.returnId, todayReturns.map(row => row.id)))
    : [];
  const revenueByType = { supply: 0, liveAnimal: 0 };
  for (const row of todaySales) {
    const split = splitSaleRevenue(row.sale, todayItems.filter(item => item.saleId === row.sale.id));
    revenueByType.supply += split.supply;
    revenueByType.liveAnimal += split.liveAnimal;
  }
  for (const item of todayReturnItems) {
    if (item.salesType === "live_animal") revenueByType.liveAnimal -= item.total;
    else revenueByType.supply -= item.total;
  }
  const productMap = new Map<number, { productId: number; name: string; quantity: number; revenue: number }>();
  for (const item of todayItems) {
    if (!item.productId) continue;
    const current = productMap.get(item.productId) ?? { productId: item.productId, name: item.productName, quantity: 0, revenue: 0 };
    current.quantity += item.quantity;
    current.revenue += item.lineTotal;
    productMap.set(item.productId, current);
  }
  const topProducts = [...productMap.values()].sort((a, b) => b.quantity - a.quantity).slice(0, 5);

  const lowStock = productRows.filter(product => product.active && product.stock <= product.safetyStock);
  const pendingPurchases = await db
    .select({ count: sql<number>`count(*)` })
    .from(purchaseOrders)
    .where(inArray(purchaseOrders.status, ["draft", "ordered"]));

  return {
    date: today,
    storeName: settings.storeName,
    metrics: {
      revenue,
      supplyRevenue: revenueByType.supply,
      liveAnimalRevenue: revenueByType.liveAnimal,
      gross,
      refunds,
      orders,
      averageTicket,
      cost,
      grossProfit: revenue - cost,
      grossMargin: revenue > 0 ? Math.round(((revenue - cost) / revenue) * 100) : 0,
    },
    trend,
    paymentMix: [...paymentMap.entries()].map(([method, total]) => ({ method, total })),
    topProducts,
    lowStock: lowStock.slice(0, 6).map(product => ({
      id: product.id,
      name: product.variantName ? `${product.name} · ${product.variantName}` : product.name,
      stock: product.stock,
      safetyStock: product.safetyStock,
      unit: product.unit,
    })),
    lowStockCount: lowStock.length,
    pendingPurchaseCount: Number(pendingPurchases[0]?.count ?? 0),
    recentSales: todaySales.slice(0, 8).map(row => ({
      ...row.sale,
      customerName: row.customerName,
      staffName: row.staffName ?? "店員",
    })),
    currentShift,
  };
}

export async function getReports(start: string, end: string) {
  const db = await dbOrThrow();
  const { from, to } = rangeFromDates(start, end);
  const saleRows = await db
    .select({ sale: sales, customerName: customers.name, staffName: staff.name })
    .from(sales)
    .leftJoin(customers, eq(sales.customerId, customers.id))
    .leftJoin(staff, eq(sales.staffId, staff.id))
    .where(and(gte(sales.createdAt, from), lte(sales.createdAt, to), sql`${sales.status} <> 'void'`))
    .orderBy(desc(sales.createdAt));
  const saleIds = saleRows.map(row => row.sale.id);
  const items = saleIds.length ? await db.select().from(saleItems).where(inArray(saleItems.saleId, saleIds)) : [];
  const returnRows = await db
    .select({ ret: saleReturns, saleNo: sales.saleNo })
    .from(saleReturns)
    .leftJoin(sales, eq(saleReturns.saleId, sales.id))
    .where(and(gte(saleReturns.createdAt, from), lte(saleReturns.createdAt, to)))
    .orderBy(desc(saleReturns.createdAt));
  const returnIds = returnRows.map(row => row.ret.id);
  const returnItems = returnIds.length
    ? await db
        .select({ ret: saleReturnItems, cost: saleItems.unitCost, salesType: saleItems.salesType, categoryId: products.categoryId })
        .from(saleReturnItems)
        .leftJoin(saleItems, eq(saleReturnItems.saleItemId, saleItems.id))
        .leftJoin(products, eq(saleReturnItems.productId, products.id))
        .where(inArray(saleReturnItems.returnId, returnIds))
    : [];
  const categoryRows = await db.select().from(categories);
  const categoryMap = new Map(categoryRows.map(category => [category.id, category]));

  const gross = saleRows.reduce((sum, row) => sum + row.sale.total, 0);
  const discounts = saleRows.reduce((sum, row) => sum + row.sale.discountAmount + row.sale.pointsDiscount, 0);
  const refunds = returnRows.reduce((sum, row) => sum + row.ret.total, 0);
  const revenue = gross - refunds;
  const cost = saleRows.reduce((sum, row) => sum + row.sale.costTotal, 0);
  const returnCost = returnItems.reduce((sum, item) => sum + (item.ret.restock ? Number(item.cost ?? 0) * item.ret.quantity : 0), 0);
  const netCost = Math.max(0, cost - returnCost);
  const orders = saleRows.length;
  const paymentFees = saleRows.reduce((sum, row) => sum + row.sale.paymentFee, 0);
  const saleTypeRevenueBySale = new Map<number, { supply: number; liveAnimal: number }>();
  for (const row of saleRows) {
    saleTypeRevenueBySale.set(row.sale.id, splitSaleRevenue(row.sale, items.filter(item => item.saleId === row.sale.id)));
  }
  const saleTypeRevenue = { supply: 0, liveAnimal: 0 };
  for (const value of saleTypeRevenueBySale.values()) {
    saleTypeRevenue.supply += value.supply;
    saleTypeRevenue.liveAnimal += value.liveAnimal;
  }
  for (const item of returnItems) {
    if (item.salesType === "live_animal") saleTypeRevenue.liveAnimal -= item.ret.total;
    else saleTypeRevenue.supply -= item.ret.total;
  }

  const dailyMap = new Map<string, number>();
  for (const row of saleRows) {
    const key = taipeiDateString(row.sale.createdAt);
    dailyMap.set(key, (dailyMap.get(key) ?? 0) + row.sale.total);
  }
  for (const row of returnRows) {
    const key = taipeiDateString(row.ret.createdAt);
    dailyMap.set(key, (dailyMap.get(key) ?? 0) - row.ret.total);
  }
  const daily = [];
  const cursor = new Date(from);
  let guard = 0;
  while (cursor <= to && guard < 370) {
    const key = taipeiDateString(cursor);
    daily.push({
      date: key,
      label: new Intl.DateTimeFormat("zh-TW", { timeZone: TAIWAN_TIME_ZONE, month: "numeric", day: "numeric" }).format(cursor),
      revenue: Math.max(0, dailyMap.get(key) ?? 0),
    });
    cursor.setDate(cursor.getDate() + 1);
    guard += 1;
  }

  const paymentMap = new Map<string, number>();
  for (const row of saleRows) paymentMap.set(row.sale.paymentMethod, (paymentMap.get(row.sale.paymentMethod) ?? 0) + row.sale.total);
  for (const row of returnRows) paymentMap.set(row.ret.refundMethod, (paymentMap.get(row.ret.refundMethod) ?? 0) - row.ret.total);

  const productMap = new Map<number, { productId: number; name: string; quantity: number; revenue: number }>();
  for (const item of items) {
    if (!item.productId) continue;
    const current = productMap.get(item.productId) ?? { productId: item.productId, name: item.productName, quantity: 0, revenue: 0 };
    current.quantity += item.quantity;
    current.revenue += item.lineTotal;
    productMap.set(item.productId, current);
  }
  for (const item of returnItems) {
    if (!item.ret.productId) continue;
    const current = productMap.get(item.ret.productId) ?? { productId: item.ret.productId, name: "退貨商品", quantity: 0, revenue: 0 };
    current.quantity -= item.ret.quantity;
    current.revenue -= item.ret.total;
    productMap.set(item.ret.productId, current);
  }

  const categoryMapTotals = new Map<number, number>();
  const productCategories = await db.select({ id: products.id, categoryId: products.categoryId }).from(products);
  const productCategoryMap = new Map(productCategories.map(product => [product.id, product.categoryId]));
  for (const item of items) {
    const categoryId = item.productId ? productCategoryMap.get(item.productId) : null;
    if (categoryId) categoryMapTotals.set(categoryId, (categoryMapTotals.get(categoryId) ?? 0) + item.lineTotal);
  }
  for (const item of returnItems) {
    const categoryId = item.ret.productId ? productCategoryMap.get(item.ret.productId) : null;
    if (categoryId) categoryMapTotals.set(categoryId, (categoryMapTotals.get(categoryId) ?? 0) - item.ret.total);
  }

  const exchangeDifferenceBySale = new Map<number, number>();
  for (const item of items) {
    if (item.productId === null && item.sku === "EXCHANGE-DIFF") {
      exchangeDifferenceBySale.set(item.saleId, (exchangeDifferenceBySale.get(item.saleId) ?? 0) + item.lineTotal);
    }
  }

  return {
    range: { start, end },
    metrics: {
      gross,
      revenue,
      refunds,
      discounts,
      cost: netCost,
      paymentFees,
      supplyRevenue: saleTypeRevenue.supply,
      liveAnimalRevenue: saleTypeRevenue.liveAnimal,
      grossProfit: revenue - netCost,
      grossMargin: revenue > 0 ? Math.round(((revenue - netCost) / revenue) * 100) : 0,
      orders,
      averageTicket: orders ? Math.round(revenue / orders) : 0,
      tax: saleRows.reduce((sum, row) => sum + row.sale.taxAmount, 0),
    },
    daily,
    paymentMix: [...paymentMap.entries()].map(([method, total]) => ({ method, total: Math.max(0, total) })),
    categories: [...categoryMapTotals.entries()]
      .map(([categoryId, revenue]) => ({
        name: categoryMap.get(categoryId)?.name ?? "未分類",
        color: categoryMap.get(categoryId)?.color ?? "#7B7164",
        revenue: Math.max(0, revenue),
      }))
      .filter(item => item.revenue > 0)
      .sort((a, b) => b.revenue - a.revenue),
    topProducts: [...productMap.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 10),
    returns: returnRows.slice(0, 20).map(row => ({ ...row.ret, saleNo: row.saleNo })),
    sales: saleRows.map(row => ({
      ...row.sale,
      customerName: row.customerName,
      staffName: row.staffName ?? "店員",
      refundTotal: returnRows.filter(item => item.ret.saleId === row.sale.id).reduce((sum, item) => sum + item.ret.total, 0),
      supplyAmount: saleTypeRevenueBySale.get(row.sale.id)?.supply ?? 0,
      liveAnimalAmount: saleTypeRevenueBySale.get(row.sale.id)?.liveAnimal ?? 0,
      exchangeDifferenceAmount: exchangeDifferenceBySale.get(row.sale.id) ?? 0,
    })),
  };
}

export async function getMonthlyExpenses(month: string) {
  const bounds = getExpenseMonthBounds(month);
  if (!bounds) throw new Error("請選擇有效月份");
  const db = await dbOrThrow();
  const { startDate: start, endDate: end } = bounds;
  const rows = await db
    .select({
      id: expenses.id,
      expenseDate: expenses.expenseDate,
      category: expenses.category,
      title: expenses.title,
      amount: expenses.amount,
      note: expenses.note,
      staffId: expenses.staffId,
      staffName: staff.name,
      createdAt: expenses.createdAt,
      updatedAt: expenses.updatedAt,
    })
    .from(expenses)
    .leftJoin(staff, eq(expenses.staffId, staff.id))
    .where(and(gte(expenses.expenseDate, start), lte(expenses.expenseDate, end)))
    .orderBy(desc(expenses.expenseDate), desc(expenses.id));

  return { month, ...summarizeExpenses(rows), rows };
}

export async function createExpense(input: {
  expenseDate: string;
  category: ExpenseCategory;
  title: string;
  amount: number;
  note?: string | null;
  staffId: number | null;
}) {
  const db = await dbOrThrow();
  await db.insert(expenses).values({ ...input, note: input.note || null });
  return { success: true } as const;
}

export async function updateExpense(input: {
  id: number;
  expenseDate: string;
  category: ExpenseCategory;
  title: string;
  amount: number;
  note?: string | null;
}) {
  const db = await dbOrThrow();
  const [existing] = await db.select({ id: expenses.id }).from(expenses).where(eq(expenses.id, input.id)).limit(1);
  if (!existing) return false;
  const { id, ...values } = input;
  await db.update(expenses).set({ ...values, note: values.note || null }).where(eq(expenses.id, id));
  return true;
}

export async function deleteExpense(id: number) {
  const db = await dbOrThrow();
  const [existing] = await db.select({ id: expenses.id }).from(expenses).where(eq(expenses.id, id)).limit(1);
  if (!existing) return false;
  await db.delete(expenses).where(eq(expenses.id, id));
  return true;
}
