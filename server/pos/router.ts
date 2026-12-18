import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { ownerProcedure, posProcedure, protectedProcedure, router } from "../_core/trpc";
import { isPosOwnerUser } from "./permissions";
import * as service from "./service";
import { expenseCategories, isValidExpenseDate, isValidExpenseMonth } from "./expense-utils";
import {
  authenticateStaff,
  changeOwnPassword,
  getPosSessionCookieOptions,
  isSameOriginRequest,
  listStaffAccounts,
  POS_SESSION_COOKIE,
  POS_SESSION_TTL_MS,
  revokeStaffSession,
  setStaffLogin,
} from "./auth";

const staffRole = z.enum(["owner", "manager", "cashier"]);
const paymentMethod = z.enum(["cash", "linepay", "transfer"]);
const refundMethod = z.enum(["cash", "card", "linepay", "transfer", "store_credit"]);
const expenseCategory = z.enum(expenseCategories);
const expenseDate = z.string().refine(isValidExpenseDate, "請輸入有效支出日期");
const expenseInput = z.object({
  expenseDate,
  category: expenseCategory,
  title: z.string().trim().min(1, "請輸入支出項目").max(120),
  amount: z.number().int().min(1, "支出金額需大於 0").max(2_147_483_647),
  note: z.string().trim().max(1000).optional().nullable(),
});

const productInput = z.object({
  name: z.string().trim().min(1, "請輸入商品名稱").max(160),
  brand: z.string().trim().max(120).optional().nullable(),
  sku: z.string().trim().min(1, "請輸入 SKU").max(64),
  barcode: z.string().trim().max(64).optional().nullable(),
  categoryId: z.number().int().positive().optional().nullable(),
  salesType: z.enum(["supply", "live_animal"]).default("supply"),
  price: z.number().int().min(0),
  cost: z.number().int().min(0),
  stock: z.number().int().min(0),
  safetyStock: z.number().int().min(0),
  unit: z.string().trim().min(1).max(16),
  description: z.string().trim().max(2000).optional().nullable(),
  variantName: z.string().trim().max(100).optional().nullable(),
  emoji: z.string().trim().max(16).optional().default(""),
  active: z.boolean(),
});

const customerInput = z.object({
  name: z.string().trim().min(1, "請輸入會員姓名").max(80),
  phone: z.string().trim().min(6, "請輸入手機號碼").max(32),
  birthday: z.string().trim().max(10).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
});

const supplierInput = z.object({
  name: z.string().trim().min(1, "請輸入供應商名稱").max(120),
  contactName: z.string().trim().max(80).optional().nullable(),
  phone: z.string().trim().max(32).optional().nullable(),
  email: z.string().trim().max(120).optional().nullable(),
  address: z.string().trim().max(255).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
  active: z.boolean().optional(),
});

function assertSameOrigin(req: Parameters<typeof isSameOriginRequest>[0]) {
  if (!isSameOriginRequest(req)) {
    throw new TRPCError({ code: "FORBIDDEN", message: "請從熊星研所工作台執行此操作" });
  }
}

function safeIdentity(principal: { staffId: number; name: string; role: "owner" | "manager" | "cashier"; username: string; mustChangePassword: boolean }) {
  return {
    kind: "staff" as const,
    staffId: principal.staffId,
    name: principal.name,
    role: principal.role,
    username: principal.username,
    mustChangePassword: principal.mustChangePassword,
  };
}

function checkoutCustomer(customer: Awaited<ReturnType<typeof service.createCustomer>>) {
  return {
    id: customer.id,
    name: customer.name,
    phone: customer.phone,
    birthday: null,
    points: customer.points,
    totalSpent: 0,
    visitCount: 0,
    notes: null,
    lastVisitAt: null,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    tier: customer.tier,
  };
}

export const posRouter = router({
  auth: router({
    me: protectedProcedure.query(({ ctx }) => {
      if (isPosOwnerUser(ctx.user)) {
        return {
          kind: "manus-admin" as const,
          staffId: null,
          name: ctx.user.name || "店主",
          role: "owner" as const,
          username: ctx.user.email || "Manus 管理者",
          mustChangePassword: false,
        };
      }
      return ctx.posStaff ? safeIdentity(ctx.posStaff) : null;
    }),
    login: protectedProcedure
      .input(z.object({ username: z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9._-]{2,31}$/), password: z.string().min(1).max(128) }))
      .mutation(async ({ ctx, input }) => {
        assertSameOrigin(ctx.req);
        let result: Awaited<ReturnType<typeof authenticateStaff>>;
        try {
          result = await authenticateStaff(input.username, input.password, ctx.user.openId);
        } catch (error) {
          if (error instanceof Error && error.message === "帳號或密碼錯誤") {
            throw new TRPCError({ code: "UNAUTHORIZED", message: "帳號或密碼錯誤" });
          }
          throw error;
        }
        const { token, principal } = result;
        ctx.res.cookie(POS_SESSION_COOKIE, token, getPosSessionCookieOptions(ctx.req));
        return { ...safeIdentity(principal), expiresInMs: POS_SESSION_TTL_MS };
      }),
    logout: protectedProcedure.mutation(async ({ ctx }) => {
      assertSameOrigin(ctx.req);
      if (ctx.posStaff) await revokeStaffSession(ctx.posStaff.sessionId);
      ctx.res.clearCookie(POS_SESSION_COOKIE, { ...getPosSessionCookieOptions(ctx.req), maxAge: 0 });
      return { success: true } as const;
    }),
    changePassword: protectedProcedure
      .input(z.object({ currentPassword: z.string().max(128).optional(), newPassword: z.string().min(12).max(128) }))
      .mutation(async ({ ctx, input }) => {
        assertSameOrigin(ctx.req);
        if (!ctx.posStaff) throw new TRPCError({ code: "UNAUTHORIZED", message: "請先登入 POS 店員帳號" });
        let result: Awaited<ReturnType<typeof changeOwnPassword>>;
        try {
          result = await changeOwnPassword(ctx.posStaff, input.currentPassword, input.newPassword);
        } catch (error) {
          if (error instanceof Error && error.message === "目前密碼不正確") {
            throw new TRPCError({ code: "UNAUTHORIZED", message: "目前密碼不正確" });
          }
          throw error;
        }
        ctx.res.cookie(POS_SESSION_COOKIE, result.token, getPosSessionCookieOptions(ctx.req));
        return safeIdentity(result.principal);
      }),
    accounts: ownerProcedure.query(() => listStaffAccounts()),
    setAccount: ownerProcedure
      .input(z.object({ staffId: z.number().int().positive(), username: z.string().max(64), temporaryPassword: z.string().min(12).max(128) }))
      .mutation(({ input }) => setStaffLogin(input.staffId, input.username, input.temporaryPassword)),
  }),

  dashboard: router({
    get: posProcedure("dashboard.read").query(() => service.getDashboard()),
  }),

  settings: router({
    get: posProcedure("settings.read").query(() => service.getSettings()),
    update: posProcedure("settings.write")
      .input(
        z.object({
          storeName: z.string().trim().min(1).max(120),
          taxId: z.string().trim().max(32),
          phone: z.string().trim().max(32),
          address: z.string().trim().max(255),
          receiptFooter: z.string().trim().max(1000).optional().nullable(),
          taxRate: z.number().int().min(0).max(30),
          pointsRate: z.number().int().min(1).max(10000),
          pointsValue: z.number().int().min(1).max(100),
          linePayFeeRateBps: z.number().int().min(0).max(1000),
          lowStockThreshold: z.number().int().min(0).max(9999),
          allowNegativeStock: z.boolean(),
        })
      )
      .mutation(({ input }) => service.updateSettings(input)),
  }),

  staff: router({
    list: posProcedure("staff.read").input(z.object({ includeInactive: z.boolean().optional() }).optional()).query(({ input }) =>
      service.listStaff(input?.includeInactive)
    ),
    create: ownerProcedure
      .input(
        z.object({
          name: z.string().trim().min(1, "請輸入員工姓名").max(80),
          role: staffRole,
          phone: z.string().trim().max(32).optional().nullable(),
          color: z.string().trim().max(16).optional(),
        })
      )
      .mutation(({ input }) => service.createStaff({ ...input, active: true })),
    update: ownerProcedure
      .input(
        z.object({
          id: z.number().int().positive(),
          name: z.string().trim().min(1).max(80).optional(),
          role: staffRole.optional(),
          phone: z.string().trim().max(32).optional().nullable(),
          color: z.string().trim().max(16).optional(),
          active: z.boolean().optional(),
        })
      )
      .mutation(({ input }) => {
        const { id, ...values } = input;
        return service.updateStaff(id, values);
      }),
  }),

  categories: router({
    list: posProcedure("categories.read").query(() => service.listCategories()),
    create: posProcedure("catalog.write")
      .input(
        z.object({
          name: z.string().trim().min(1).max(80),
          color: z.string().trim().max(16).optional(),
          icon: z.string().trim().max(32).optional(),
          sortOrder: z.number().int().optional(),
        })
      )
      .mutation(({ input }) => service.createCategory({ ...input, active: true })),
    update: posProcedure("catalog.write")
      .input(
        z.object({
          id: z.number().int().positive(),
          name: z.string().trim().min(1).max(80).optional(),
          color: z.string().trim().max(16).optional(),
          icon: z.string().trim().max(32).optional(),
          sortOrder: z.number().int().optional(),
          active: z.boolean().optional(),
        })
      )
      .mutation(({ input }) => {
        const { id, ...values } = input;
        return service.updateCategory(id, values);
      }),
    delete: posProcedure("catalog.write")
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(({ input }) => service.deleteCategory(input.id)),
  }),

  products: router({
    list: posProcedure("catalog.read")
      .input(
        z
          .object({
            search: z.string().optional(),
            categoryId: z.number().int().positive().optional(),
            status: z.enum(["active", "inactive", "all"]).optional(),
            lowStock: z.boolean().optional(),
            includeInactive: z.boolean().optional(),
          })
          .optional()
      )
      .query(async ({ ctx, input }) => {
        const rows = await service.listProducts(input ?? {});
        if (isPosOwnerUser(ctx.user) || ctx.posStaff?.role !== "cashier") return rows;
        return rows.map(row => ({ ...row, cost: 0, margin: 0 }));
      }),
    get: posProcedure("catalog.write").input(z.object({ id: z.number().int().positive() })).query(({ input }) => service.getProduct(input.id)),
    create: posProcedure("catalog.write").input(productInput).mutation(({ input }) =>
      service.createProduct({
        ...input,
        barcode: input.barcode || null,
        brand: input.brand || null,
        categoryId: input.categoryId || null,
        description: input.description || null,
        variantName: input.variantName || null,
        emoji: input.emoji ?? "",
      })
    ),
    createVariants: posProcedure("catalog.write")
      .input(z.object({
        name: z.string().trim().min(1, "請輸入商品名稱").max(160),
        brand: z.string().trim().max(120).optional().nullable(),
        categoryId: z.number().int().positive().optional().nullable(),
        salesType: z.enum(["supply", "live_animal"]).default("supply"),
        safetyStock: z.number().int().min(0),
        unit: z.string().trim().min(1).max(16),
        description: z.string().trim().max(2000).optional().nullable(),
        variants: z.array(z.object({
          variantName: z.string().trim().min(1, "請填寫規格名稱").max(100),
          sku: z.string().trim().min(1, "請輸入 SKU").max(64),
          barcode: z.string().trim().max(64).optional().nullable(),
          price: z.number().int().min(0),
          cost: z.number().int().min(0),
          stock: z.number().int().min(0),
        })).min(2, "規格商品至少需要兩種規格").max(30),
      }))
      .mutation(({ input }) => service.createProductVariants({
        ...input,
        brand: input.brand || null,
        categoryId: input.categoryId || null,
        description: input.description || null,
      })),
    convertToVariants: posProcedure("catalog.write")
      .input(z.object({
        id: z.number().int().positive(),
        name: z.string().trim().min(1, "請輸入商品名稱").max(160),
        firstVariantName: z.string().trim().min(1, "請填寫第一個規格名稱").max(100),
        variants: z.array(z.object({
          variantName: z.string().trim().min(1, "請填寫規格名稱").max(100),
          sku: z.string().trim().min(1, "請輸入 SKU").max(64),
          barcode: z.string().trim().max(64).optional().nullable(),
          price: z.number().int().min(0),
          cost: z.number().int().min(0),
          stock: z.number().int().min(0),
        })).min(1, "至少需要新增一個規格").max(29, "最多可新增 29 個規格"),
      }))
      .mutation(({ input }) => service.convertProductToVariants({
        ...input,
        variants: input.variants.map(variant => ({ ...variant, barcode: variant.barcode || null })),
      })),
    update: posProcedure("catalog.write").input(productInput.partial().extend({ id: z.number().int().positive() })).mutation(({ ctx, input }) => {
      const { id, ...values } = input;
      return service.updateProduct(id, {
        ...values,
        barcode: values.barcode === "" ? null : values.barcode,
        brand: values.brand === "" ? null : values.brand,
        categoryId: values.categoryId === 0 ? null : values.categoryId,
      }, ctx.posStaff?.staffId);
    }),
    delete: posProcedure("catalog.write").input(z.object({ id: z.number().int().positive() })).mutation(({ input }) => service.deleteProduct(input.id)),
  }),

  inventory: router({
    overview: posProcedure("inventory.read").query(() => service.inventoryOverview()),
    adjust: posProcedure("inventory.write")
      .input(
        z.object({
          productId: z.number().int().positive(),
          quantity: z.number().int().refine(value => value !== 0, "調整數量不可為 0"),
          type: z.enum(["adjustment", "damage"]),
          note: z.string().trim().max(500).optional(),
        })
      )
      .mutation(({ ctx, input }) => service.adjustStock({ ...input, staffId: ctx.posStaff?.staffId })),
    movements: posProcedure("inventory.read")
      .input(z.object({ productId: z.number().int().positive().optional(), limit: z.number().int().min(1).max(300).optional() }).optional())
      .query(({ input }) => service.listStockMovements(input ?? {})),
  }),

  customers: router({
    lookup: posProcedure("customers.lookup")
      .input(z.object({ search: z.string().optional() }).optional())
      .query(async ({ input }) => (await service.listCustomers({ search: input?.search })).map(checkoutCustomer)),
    list: posProcedure("customers.read")
      .input(z.object({ search: z.string().optional(), tier: z.string().optional() }).optional())
      .query(({ input }) => service.listCustomers(input ?? {})),
    get: posProcedure("customers.read").input(z.object({ id: z.number().int().positive() })).query(({ input }) => service.getCustomer(input.id)),
    create: posProcedure("customers.create").input(customerInput).mutation(async ({ input }) =>
      checkoutCustomer(await service.createCustomer({ ...input, birthday: input.birthday || null, notes: input.notes || null }))
    ),
    update: posProcedure("customers.write")
      .input(customerInput.partial().extend({ id: z.number().int().positive() }))
      .mutation(({ input }) => {
        const { id, ...values } = input;
        return service.updateCustomer(id, values);
      }),
    adjustPoints: posProcedure("customers.points")
      .input(z.object({ id: z.number().int().positive(), delta: z.number().int().refine(value => value !== 0, "點數調整不可為 0") }))
      .mutation(({ input }) => service.adjustCustomerPoints(input.id, input.delta)),
  }),

  suppliers: router({
    list: posProcedure("suppliers.read").input(z.object({ search: z.string().optional() }).optional()).query(({ input }) =>
      service.listSuppliers(input?.search)
    ),
    create: posProcedure("suppliers.write").input(supplierInput).mutation(({ input }) =>
      service.createSupplier({ ...input, active: input.active ?? true })
    ),
    update: posProcedure("suppliers.write")
      .input(supplierInput.partial().extend({ id: z.number().int().positive() }))
      .mutation(({ input }) => {
        const { id, ...values } = input;
        return service.updateSupplier(id, values);
      }),
  }),

  purchases: router({
    list: posProcedure("purchases.read")
      .input(z.object({ status: z.string().optional(), search: z.string().optional() }).optional())
      .query(({ input }) => service.listPurchaseOrders(input ?? {})),
    get: posProcedure("purchases.read").input(z.object({ id: z.number().int().positive() })).query(({ input }) => service.getPurchaseOrder(input.id)),
    create: posProcedure("purchases.write")
      .input(
        z.object({
          supplierId: z.number().int().positive(),
          expectedDate: z.string().max(10).optional(),
          notes: z.string().trim().max(1000).optional(),
          items: z.array(z.object({
            productId: z.number().int().positive(),
            quantity: z.number().int().min(1),
            unitCost: z.number().int().min(0),
          })).min(1, "採購單至少需要一項商品"),
        })
      )
      .mutation(({ ctx, input }) => service.createPurchaseOrder({ ...input, staffId: ctx.posStaff?.staffId })),
    receive: posProcedure("purchases.write")
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(({ ctx, input }) => service.receivePurchaseOrder(input.id, ctx.posStaff?.staffId)),
    cancel: posProcedure("purchases.write").input(z.object({ id: z.number().int().positive() })).mutation(({ input }) =>
      service.cancelPurchaseOrder(input.id)
    ),
  }),

  preorders: router({
    list: posProcedure("preorders.read")
      .input(z.object({
        status: z.enum(["all", "ordered", "arrived", "picked_up", "cancelled"]).optional(),
        search: z.string().max(120).optional(),
        page: z.number().int().min(0).max(100_000).optional(),
      }).optional())
      .query(({ input }) => service.listPreorders(input ?? {})),
    get: posProcedure("preorders.read").input(z.object({ id: z.number().int().positive() })).query(({ input }) => service.getPreorder(input.id)),
    create: posProcedure("preorders.write")
      .input(z.object({
        customerName: z.string().trim().min(1, "請輸入客人姓名").max(80),
        customerPhone: z.string().trim().min(6, "請輸入有效聯絡電話").max(32),
        expectedDate: z.string().max(10).optional(),
        deposit: z.number().int().min(0).max(2_147_483_647),
        notes: z.string().trim().max(1000).optional(),
        items: z.array(z.object({
          productId: z.number().int().positive(),
          quantity: z.number().int().min(1).max(1_000_000),
          unitPrice: z.number().int().min(0).max(2_147_483_647),
        })).min(1, "預購單至少需要一項商品"),
      }))
      .mutation(({ ctx, input }) => service.createPreorder({ ...input, staffId: ctx.posStaff?.staffId })),
    updateStatus: posProcedure("preorders.write")
      .input(z.object({ id: z.number().int().positive(), status: z.enum(["arrived", "picked_up", "cancelled"]) }))
      .mutation(({ input }) => service.updatePreorderStatus(input.id, input.status)),
  }),

  shifts: router({
    current: posProcedure("shifts.current").query(({ ctx }) =>
      service.getCurrentShift(isPosOwnerUser(ctx.user) || ctx.posStaff?.role !== "cashier" ? undefined : ctx.posStaff.staffId)
    ),
    list: posProcedure("shifts.list").input(z.object({ limit: z.number().int().min(1).max(100).optional() }).optional()).query(({ ctx, input }) =>
      service.listShifts(input?.limit, isPosOwnerUser(ctx.user) || ctx.posStaff?.role !== "cashier" ? undefined : ctx.posStaff.staffId)
    ),
    open: posProcedure("shifts.open")
      .input(z.object({ openingFloat: z.number().int().min(0), note: z.string().trim().max(500).optional() }))
      .mutation(({ ctx, input }) => service.openShift({ ...input, staffId: ctx.posStaff?.staffId })),
    close: posProcedure("shifts.close")
      .input(z.object({ shiftId: z.number().int().positive(), actualCash: z.number().int().min(0), note: z.string().trim().max(500).optional() }))
      .mutation(({ ctx, input }) => service.closeShift({ ...input, staffId: ctx.posStaff?.staffId, restrictToStaff: !isPosOwnerUser(ctx.user) && ctx.posStaff?.role === "cashier" })),
  }),

  sales: router({
    list: posProcedure("sales.list")
      .input(
        z
          .object({
            search: z.string().optional(),
            start: z.string().optional(),
            end: z.string().optional(),
            paymentMethod: z.string().optional(),
            status: z.string().optional(),
            limit: z.number().int().min(1).max(200).optional(),
            offset: z.number().int().min(0).optional(),
          })
          .optional()
      )
      .query(({ input }) => service.listSales(input ?? {})),
    get: posProcedure("sales.read").input(z.object({ id: z.number().int().positive() })).query(({ input }) => service.getSale(input.id)),
    checkout: posProcedure("sales.checkout")
      .input(
        z.object({
          items: z.array(z.object({
            productId: z.number().int().positive(),
            quantity: z.number().int().min(1),
            discountAmount: z.number().int().min(0).optional(),
          })).default([]),
          exchangeDifferences: z.array(z.object({
            description: z.string().trim().min(1, "請填寫換入商品說明").max(120),
            amount: z.number().int().min(1, "補差額必須大於 0"),
          })).max(10).default([]),
          customerId: z.number().int().positive().optional().nullable(),
          discountAmount: z.number().int().min(0).optional(),
          pointsToRedeem: z.number().int().min(0).optional(),
          paymentMethod,
          cashReceived: z.number().int().min(0).optional(),
          note: z.string().trim().max(1000).optional(),
        }).refine(input => input.items.length > 0 || input.exchangeDifferences.length > 0, { message: "購物車是空的", path: ["items"] })
      )
      .mutation(({ ctx, input }) => service.createSale({ ...input, staffId: ctx.posStaff?.staffId })),
    return: posProcedure("sales.return")
      .input(
        z.object({
          saleId: z.number().int().positive(),
          items: z.array(z.object({
            saleItemId: z.number().int().positive(),
            quantity: z.number().int().min(0),
            restock: z.boolean().default(true),
          })),
          refundMethod,
          reason: z.string().trim().max(1000).optional(),
        })
      )
      .mutation(({ ctx, input }) => service.createReturn({ ...input, staffId: ctx.posStaff?.staffId })),
    void: posProcedure("sales.void")
      .input(z.object({ saleId: z.number().int().positive(), reason: z.string().trim().min(1, "請填寫作廢原因").max(1000), confirmUnpaid: z.literal(true) }))
      .mutation(({ ctx, input }) => service.voidSale({ ...input, staffId: ctx.posStaff?.staffId })),
    deleteTest: posProcedure("sales.deleteTest")
      .input(z.object({ saleId: z.number().int().positive(), reason: z.string().trim().min(1, "請填寫刪除原因").max(1000), confirmUnpaid: z.literal(true) }))
      .mutation(({ ctx, input }) => service.deleteUnpaidSale({ ...input, staffId: ctx.posStaff?.staffId })),
  }),

  reports: router({
    get: posProcedure("reports.read")
      .input(z.object({ start: z.string().min(10).max(10), end: z.string().min(10).max(10) }))
      .query(({ input }) => service.getReports(input.start, input.end)),
  }),

  expenses: router({
    list: posProcedure("expenses.read")
      .input(z.object({ month: z.string().refine(isValidExpenseMonth, "請選擇有效月份") }))
      .query(({ input }) => service.getMonthlyExpenses(input.month)),
    create: posProcedure("expenses.write")
      .input(expenseInput)
      .mutation(({ ctx, input }) => service.createExpense({ ...input, staffId: ctx.posStaff?.staffId ?? null })),
    update: posProcedure("expenses.write")
      .input(expenseInput.extend({ id: z.number().int().positive() }))
      .mutation(async ({ input }) => {
        const { id, ...values } = input;
        const updated = await service.updateExpense({ id, ...values });
        if (!updated) throw new TRPCError({ code: "NOT_FOUND", message: "找不到這筆支出紀錄" });
        return { success: true } as const;
      }),
    delete: posProcedure("expenses.write")
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ input }) => {
        const deleted = await service.deleteExpense(input.id);
        if (!deleted) throw new TRPCError({ code: "NOT_FOUND", message: "找不到這筆支出紀錄" });
        return { success: true } as const;
      }),
  }),
});
