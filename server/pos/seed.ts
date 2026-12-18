import { eq, sql } from "drizzle-orm";
import {
  categories,
  customers,
  products,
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
import { startOfTaipeiDay, taipeiDateString } from "./service";

let seedPromise: Promise<void> | null = null;

function insertId(result: unknown): number {
  const first = Array.isArray(result) ? result[0] : result;
  return Number((first as { insertId?: number } | null)?.insertId ?? 0);
}

const categorySeed = [
  { name: "主食飼料", color: "#B98226", icon: "Wheat", sortOrder: 1 },
  { name: "墊材用品", color: "#8A9A5B", icon: "Layers", sortOrder: 2 },
  { name: "籠具佈置", color: "#C96B5A", icon: "Home", sortOrder: 3 },
  { name: "飲水器皿", color: "#5B8FA6", icon: "Droplets", sortOrder: 4 },
  { name: "零食點心", color: "#D89B6A", icon: "Cookie", sortOrder: 5 },
  { name: "玩具運動", color: "#8B7BB5", icon: "ToyBrick", sortOrder: 6 },
  { name: "外出用品", color: "#71808B", icon: "Briefcase", sortOrder: 7 },
  { name: "清潔除臭", color: "#6F8D7C", icon: "Sparkles", sortOrder: 8 },
];

const productSeed = [
  ["倉鼠綜合主食 500g", "HS-FD-001", "4712001000011", 0, 320, 185, 42, 10, "包", "🌾", "均衡配方，含穀物、種子與乾燥蔬菜。"],
  ["無穀低敏主食 400g", "HS-FD-002", "4712001000028", 0, 390, 230, 18, 8, "包", "🌱", "適合腸胃敏感的倉鼠，無小麥與玉米。"],
  ["實驗室鼠主食 1kg", "HS-FD-003", "4712001000035", 0, 450, 275, 26, 8, "包", "🥣", "高纖配方，適合成鼠日常主食。"],
  ["凍乾雞肉小粒 60g", "HS-FD-004", "4712001000042", 0, 220, 120, 35, 10, "罐", "🍗", "原肉凍乾，作為訓練與互動獎勵。"],
  ["天然紙棉墊材 1kg", "HS-BD-001", "4712001000059", 1, 280, 160, 54, 12, "包", "🧻", "柔軟吸水、低粉塵，適合築巢。"],
  ["松木砂墊材 2kg", "HS-BD-002", "4712001000066", 1, 180, 95, 31, 10, "包", "🌲", "天然松木香，吸濕除臭。"],
  ["玉米梗墊材 1kg", "HS-BD-003", "4712001000073", 1, 210, 115, 22, 8, "包", "🌽", "可分解植物纖維，清爽透氣。"],
  ["蘆葦草編織墊 20cm", "HS-BD-004", "4712001000080", 1, 160, 80, 14, 6, "片", "🍃", "可啃咬、可躺臥的天然草墊。"],
  ["極簡壓克力籠 60cm", "HS-CG-001", "4712001000097", 2, 2680, 1750, 6, 2, "組", "🏠", "高透明度、好清潔，含通風上蓋。"],
  ["加高整理箱籠 70cm", "HS-CG-002", "4712001000103", 2, 1580, 990, 9, 3, "組", "📦", "大底面積，適合喜歡挖掘的倉鼠。"],
  ["陶瓷躲避屋 小款", "HS-CG-003", "4712001000110", 2, 390, 180, 17, 6, "個", "🏺", "涼感陶瓷，夏季消暑首選。"],
  ["松木小木屋 中款", "HS-CG-004", "4712001000127", 2, 520, 260, 11, 4, "個", "🪵", "天然松木，附可拆式屋頂。"],
  ["靜音滾輪 21cm", "HS-CG-005", "4712001000134", 2, 680, 360, 13, 5, "個", "🎡", "雙軸承靜音設計，守護夜間睡眠。"],
  ["無聲飛碟輪 18cm", "HS-CG-006", "4712001000141", 2, 590, 310, 8, 4, "個", "🛸", "低角度跑面，適合中小型倉鼠。"],
  ["真空飲水器 80ml", "HS-WT-001", "4712001000158", 3, 260, 120, 24, 8, "個", "💧", "防漏真空設計，外出也能安心補水。"],
  ["不鏽鋼重力水瓶 120ml", "HS-WT-002", "4712001000165", 3, 350, 175, 16, 6, "個", "🚰", "重力出水，耐咬不鏽鋼瓶口。"],
  ["陶瓷飲水盆 8cm", "HS-WT-003", "4712001000172", 3, 150, 65, 28, 8, "個", "🥛", "穩重不易翻倒，容易清洗。"],
  ["凍乾麵包蟲 40g", "HS-TR-001", "4712001000189", 4, 180, 90, 40, 12, "罐", "🐛", "高蛋白天然零食，適合少量獎勵。"],
  ["南瓜脆片 35g", "HS-TR-002", "4712001000196", 4, 120, 55, 48, 12, "包", "🎃", "低溫烘乾，保留自然香甜。"],
  ["草莓凍乾 20g", "HS-TR-003", "4712001000202", 4, 150, 70, 23, 8, "罐", "🍓", "無添加糖，酸甜好入口。"],
  ["葵花籽點心 100g", "HS-TR-004", "4712001000219", 4, 90, 38, 55, 15, "包", "🌻", "經典小點心，適合互動訓練。"],
  ["天然蘋果木啃咬棒", "HS-PL-001", "4712001000226", 5, 120, 45, 36, 10, "支", "🍎", "無農藥蘋果木，幫助磨牙。"],
  ["紙管隧道 2 入", "HS-PL-002", "4712001000233", 5, 160, 65, 21, 8, "組", "🌀", "可自由拼接的躲藏與探索空間。"],
  ["挖掘沙盆 25cm", "HS-PL-003", "4712001000240", 5, 320, 150, 12, 5, "個", "🏖️", "滿足挖掘天性，附防砂擋板。"],
  ["透氣外出提籠", "HS-OT-001", "4712001000257", 6, 890, 510, 7, 3, "個", "🧺", "通風上蓋與安全扣環，看診出遊皆宜。"],
  ["外出保暖墊 小款", "HS-OT-002", "4712001000264", 6, 290, 140, 15, 5, "片", "🧶", "柔軟短毛絨，冬季外出保暖。"],
  ["倉鼠專用浴沙 1kg", "HS-CL-001", "4712001000271", 7, 240, 110, 37, 10, "包", "🛁", "細緻低粉塵，幫助清潔毛髮。"],
  ["除臭活性碳 300g", "HS-CL-002", "4712001000288", 7, 190, 85, 29, 8, "盒", "⚫", "天然活性碳，吸附異味與濕氣。"],
  ["環境清潔噴霧 250ml", "HS-CL-003", "4712001000295", 7, 260, 105, 19, 6, "瓶", "🫧", "無香精配方，清潔籠具表面。"],
];

const customerSeed = [
  ["陳小滿", "0912-345-678", "1994-03-12", "喜歡三線鼠，固定回購紙棉。"],
  ["林可可", "0922-118-520", "1990-11-02", "兩隻布丁鼠，偏好無穀主食。"],
  ["王毛豆", "0933-527-901", "1998-07-21", "第一次養倉鼠，需要佈置建議。"],
  ["張栗子", "0955-260-414", "1988-01-09", "長期購買 21cm 靜音滾輪。"],
  ["李星星", "0966-830-272", "2001-05-30", "喜歡草莓凍乾與紙管隧道。"],
  ["黃麻糬", "0977-415-863", "1992-09-17", "有一隻老公公鼠，需要低粉塵墊材。"],
  ["吳花生", "0988-603-129", "1985-12-25", "一次購買大量主食與浴沙。"],
  ["周布丁", "0910-772-341", "1996-04-08", "固定每月初回店補貨。"],
];

const supplierSeed = [
  ["毛球小農糧食社", "李美惠", "02-2568-1234", "service@furballfarm.tw", "新北市汐止區福德一路 88 號", "主食與凍乾零食，週二、週五配送。"],
  ["森木墊材工坊", "陳建志", "03-456-7788", "hello@senwood.tw", "桃園市龍潭區中興路 201 號", "紙棉與木屑，最低訂購 10 包。"],
  ["小宇宙籠具設計", "王品妤", "04-2233-8899", "order@tinyverse.tw", "台中市北區進化北路 56 號", "壓克力籠與陶瓷躲避屋。"],
  ["沐光寵物清潔", "張家瑋", "07-556-9911", "sales@muguang.tw", "高雄市左營區自由二路 18 號", "浴沙、除臭與環境清潔用品。"],
];

export async function ensureSeedData() {
  if (seedPromise) return seedPromise;
  seedPromise = runSeed().catch(error => {
    seedPromise = null;
    throw error;
  });
  return seedPromise;
}

async function runSeed() {
  const db = await getDb();
  if (!db) return;
  const [existing] = await db.select({ count: sql<number>`count(*)` }).from(products);
  if (Number(existing?.count ?? 0) > 0) return;

  await db.transaction(async tx => {
    await tx
      .insert(storeSettings)
      .values({
        id: 1,
        storeName: "熊星研所",
        taxId: "93123456",
        phone: "02-2345-6789",
        address: "台北市大安區星星街 12 號 1 樓",
        receiptFooter: "謝謝你把毛孩的日常交給熊星研所。\n商品有疑問，歡迎帶收據回店找我們。\nIG：@bearstar.lab",
        taxRate: 5,
        pointsRate: 100,
        pointsValue: 1,
        lowStockThreshold: 5,
        allowNegativeStock: false,
      })
      .onDuplicateKeyUpdate({ set: { storeName: "熊星研所" } });

    const staffRows = await tx
      .insert(staff)
      .values([
        { name: "小熊店長", role: "owner", phone: "0912-000-111", color: "#214E3B", active: true },
        { name: "星醬", role: "manager", phone: "0912-000-222", color: "#B98226", active: true },
        { name: "毛球", role: "cashier", phone: "0912-000-333", color: "#C96B5A", active: true },
      ]);
    void staffRows;

    const insertedCategories = await tx.insert(categories).values(categorySeed.map(item => ({ ...item, active: true })));
    void insertedCategories;
    const categoryRows = await tx.select().from(categories).orderBy(categories.sortOrder);
    const categoryMap = new Map(categoryRows.map(row => [row.sortOrder - 1, row.id]));

    const productValues = productSeed.map(row => ({
      name: row[0] as string,
      sku: row[1] as string,
      barcode: row[2] as string,
      categoryId: categoryMap.get(Number(row[3])) ?? null,
      price: Number(row[4]),
      cost: Number(row[5]),
      stock: Number(row[6]),
      safetyStock: Number(row[7]),
      unit: row[8] as string,
      emoji: row[9] as string,
      description: row[10] as string,
      active: true,
    }));
    const insertedProducts = await tx.insert(products).values(productValues);
    void insertedProducts;
    const productRows = await tx.select().from(products).orderBy(products.id);
    const initialMovements = productRows.map(product => ({
      productId: product.id,
      type: "initial" as const,
      quantity: product.stock,
      beforeStock: 0,
      afterStock: product.stock,
      reference: "開幕盤點",
      note: "示範門市初始庫存",
    }));
    if (initialMovements.length) await tx.insert(stockMovements).values(initialMovements);

    await tx.insert(customers).values(
      customerSeed.map(row => ({
        name: row[0],
        phone: row[1],
        birthday: row[2],
        notes: row[3],
        points: 0,
        totalSpent: 0,
        visitCount: 0,
      }))
    );

    await tx.insert(suppliers).values(
      supplierSeed.map(row => ({
        name: row[0],
        contactName: row[1],
        phone: row[2],
        email: row[3],
        address: row[4],
        notes: row[5],
        active: true,
      }))
    );
    const supplierRows = await tx.select().from(suppliers).orderBy(suppliers.id);
    const supplierIds = supplierRows.map(row => row.id);

    const poTotal = productRows.slice(0, 4).reduce((sum, product) => sum + product.cost * 10, 0);
    const poInsert = await tx.insert(purchaseOrders).values({
      orderNo: `CG-${taipeiDateString().replaceAll("-", "")}-0001`,
      supplierId: supplierIds[0],
      status: "ordered",
      subtotal: poTotal,
      total: poTotal,
      expectedDate: taipeiDateString(new Date(Date.now() + 3 * 86400000)),
      notes: "週五下午送貨，請先電話聯絡。",
      createdBy: 1,
    });
    const poId = insertId(poInsert);
    await tx.insert(purchaseOrderItems).values(
      productRows.slice(0, 4).map(product => ({
        purchaseOrderId: poId,
        productId: product.id,
        productName: product.name,
        quantity: 10,
        unitCost: product.cost,
        total: product.cost * 10,
      }))
    );

    const shiftInsert = await tx.insert(shifts).values({
      staffId: 1,
      openingFloat: 2000,
      status: "open",
      openedAt: startOfTaipeiDay(),
      note: "示範班次，可直接體驗收銀流程。",
    });
    const shiftId = insertId(shiftInsert);

    const customerRows = await tx.select().from(customers).orderBy(customers.id);
    const stockMap = new Map(productRows.map(product => [product.id, product.stock]));
    const paymentCycle = ["cash", "linepay", "card", "cash", "transfer"] as const;
    const sampleLineRefs: { saleId: number; saleItemId: number; productId: number; lineTotal: number; quantity: number; unitPrice: number; customerId: number | null }[] = [];
    const sampleSaleIds: number[] = [];
    let todaySaleCount = 0;

    for (let dayOffset = 6; dayOffset >= 0; dayOffset -= 1) {
      const date = new Date();
      date.setDate(date.getDate() - dayOffset);
      const dayString = taipeiDateString(date);
      const salesToday = 4 + ((dayOffset * 3) % 3);
      for (let index = 0; index < salesToday; index += 1) {
        const itemCount = 1 + ((dayOffset + index) % 3);
        const picked: typeof productRows = [];
        for (let offset = 0; offset < itemCount; offset += 1) {
          const product = productRows[(dayOffset * 7 + index * 5 + offset * 3) % productRows.length];
          if (!picked.find(item => item.id === product.id)) picked.push(product);
        }
        const quantities = picked.map((_, offset) => ((dayOffset + index + offset) % 5 === 0 ? 2 : 1));
        const subtotal = picked.reduce((sum, product, offset) => sum + product.price * quantities[offset], 0);
        const discountAmount = index === 0 ? 20 : 0;
        const customer = index % 3 === 0 ? customerRows[(dayOffset + index) % customerRows.length] : null;
        const pointsToRedeem = customer && customer.points >= 20 && index % 4 === 0 ? 20 : 0;
        const total = Math.max(0, subtotal - discountAmount - pointsToRedeem);
        const paymentMethod = paymentCycle[(dayOffset + index) % paymentCycle.length];
        const cashReceived = paymentMethod === "cash" ? Math.ceil(total / 100) * 100 : total;
        const changeDue = paymentMethod === "cash" ? cashReceived - total : 0;
        const createdAt = new Date(`${dayString}T${String(11 + (index % 6)).padStart(2, "0")}:${String(10 + index * 7).padStart(2, "0")}:00+08:00`);
        const saleInsert = await tx.insert(sales).values({
          saleNo: `XS-${dayString.replaceAll("-", "")}-${String(index + 1).padStart(4, "0")}`,
          customerId: customer?.id ?? null,
          staffId: 1 + (index % 3),
          shiftId: dayOffset === 0 ? shiftId : null,
          subtotal,
          discountAmount,
          pointsDiscount: pointsToRedeem,
          pointsEarned: customer ? Math.floor(total / 100) : 0,
          taxAmount: Math.round(total - total / 1.05),
          total,
          costTotal: picked.reduce((sum, product, offset) => sum + product.cost * quantities[offset], 0),
          paymentMethod,
          cashReceived,
          changeDue,
          status: "completed",
          note: index === 0 ? "示範交易" : null,
          createdAt,
        });
        const saleId = insertId(saleInsert);
        sampleSaleIds.push(saleId);
        if (dayOffset === 0) todaySaleCount += 1;
        for (let offset = 0; offset < picked.length; offset += 1) {
          const product = picked[offset];
          const quantity = quantities[offset];
          const lineDiscount = offset === 0 ? discountAmount : 0;
          const lineTotal = product.price * quantity - lineDiscount;
          const itemInsert = await tx.insert(saleItems).values({
            saleId,
            productId: product.id,
            productName: product.name,
            sku: product.sku,
            quantity,
            returnedQty: 0,
            unitPrice: product.price,
            unitCost: product.cost,
            discountAmount: lineDiscount,
            lineTotal,
          });
          sampleLineRefs.push({
            saleId,
            saleItemId: insertId(itemInsert),
            productId: product.id,
            lineTotal,
            quantity,
            unitPrice: product.price,
            customerId: customer?.id ?? null,
          });
          const beforeStock = stockMap.get(product.id) ?? product.stock;
          const afterStock = beforeStock - quantity;
          stockMap.set(product.id, afterStock);
          await tx
            .update(products)
            .set({ stock: sql`${products.stock} - ${quantity}` })
            .where(eq(products.id, product.id));
          await tx.insert(stockMovements).values({
            productId: product.id,
            type: "sale",
            quantity: -quantity,
            beforeStock,
            afterStock,
            reference: `XS-${dayString.replaceAll("-", "")}-${String(index + 1).padStart(4, "0")}`,
            note: "示範交易出庫",
            staffId: 1 + (index % 3),
            createdAt,
          });
        }
        if (customer) {
          await tx
            .update(customers)
            .set({
              points: customer.points - pointsToRedeem + Math.floor(total / 100),
              totalSpent: customer.totalSpent + total,
              visitCount: customer.visitCount + 1,
              lastVisitAt: createdAt,
            })
            .where(eq(customers.id, customer.id));
          customer.points = customer.points - pointsToRedeem + Math.floor(total / 100);
          customer.totalSpent += total;
          customer.visitCount += 1;
        }
      }
    }

    const returnTarget = sampleLineRefs.find(line => line.saleId === sampleSaleIds[4] && line.quantity >= 1);
    if (returnTarget) {
      const returnDate = new Date();
      returnDate.setDate(returnDate.getDate() - 2);
      returnDate.setHours(15, 20, 0, 0);
      const refund = returnTarget.unitPrice;
      const returnInsert = await tx.insert(saleReturns).values({
        returnNo: `TH-${taipeiDateString(returnDate).replaceAll("-", "")}-0001`,
        saleId: returnTarget.saleId,
        staffId: 2,
        total: refund,
        refundMethod: "cash",
        reason: "尺寸不合，顧客更換其他款式。",
        createdAt: returnDate,
      });
      const returnId = insertId(returnInsert);
      await tx.insert(saleReturnItems).values({
        returnId,
        saleItemId: returnTarget.saleItemId,
        productId: returnTarget.productId,
        quantity: 1,
        unitPrice: returnTarget.unitPrice,
        total: refund,
      });
      await tx
        .update(saleItems)
        .set({ returnedQty: 1 })
        .where(eq(saleItems.id, returnTarget.saleItemId));
      await tx.update(sales).set({ status: "partially_refunded" }).where(eq(sales.id, returnTarget.saleId));
      const [product] = await tx.select().from(products).where(eq(products.id, returnTarget.productId)).limit(1);
      if (product) {
        const beforeStock = stockMap.get(product.id) ?? product.stock;
        const afterStock = beforeStock + 1;
        stockMap.set(product.id, afterStock);
        await tx.update(products).set({ stock: afterStock }).where(eq(products.id, product.id));
        await tx.insert(stockMovements).values({
          productId: product.id,
          type: "return",
          quantity: 1,
          beforeStock,
          afterStock,
          reference: `TH-${taipeiDateString(returnDate).replaceAll("-", "")}-0001`,
          note: "示範退貨回補",
          staffId: 2,
          createdAt: returnDate,
        });
      }
      if (returnTarget.customerId) {
        await tx
          .update(customers)
          .set({ totalSpent: sql`greatest(0, ${customers.totalSpent} - ${refund})` })
          .where(eq(customers.id, returnTarget.customerId));
      }
    }

    const [todayAgg] = await tx
      .select({
        count: sql<number>`count(*)`,
        total: sql<number>`coalesce(sum(${sales.total}),0)`,
        cash: sql<number>`coalesce(sum(case when ${sales.paymentMethod} = 'cash' then ${sales.total} else 0 end),0)`,
      })
      .from(sales)
      .where(eq(sales.shiftId, shiftId));
    await tx
      .update(shifts)
      .set({
        ordersCount: Number(todayAgg?.count ?? 0),
        totalSales: Number(todayAgg?.total ?? 0),
        cashSales: Number(todayAgg?.cash ?? 0),
      })
      .where(eq(shifts.id, shiftId));

    await tx.insert(sequences).values({ key: "sale", value: todaySaleCount }).onDuplicateKeyUpdate({ set: { value: todaySaleCount } });
    await tx.insert(sequences).values({ key: "return", value: 1 }).onDuplicateKeyUpdate({ set: { value: 1 } });
    await tx.insert(sequences).values({ key: "purchase", value: 1 }).onDuplicateKeyUpdate({ set: { value: 1 } });
  });
}
