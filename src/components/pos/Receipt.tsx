import { BrandMark } from "@/components/pos/BrandMark";
import { formatDateTime, formatMoney, paymentLabels } from "@/lib/pos-utils";

export type ReceiptItem = {
  name: string;
  quantity: number;
  unitPrice: number;
  discountAmount: number;
  lineTotal: number;
};

export type ReceiptSale = {
  saleNo: string;
  createdAt?: Date | string | null;
  customerName?: string | null;
  staffName?: string | null;
  subtotal: number;
  discountAmount: number;
  pointsDiscount: number;
  taxAmount: number;
  total: number;
  paymentMethod: string;
  cashReceived: number;
  changeDue: number;
  pointsEarned: number;
  items: ReceiptItem[];
};

export function Receipt({
  sale,
  store,
  staffName,
}: {
  sale: ReceiptSale;
  store: {
    storeName: string;
    taxId: string;
    phone: string;
    address: string;
    receiptFooter: string | null;
    taxRate: number;
  };
  staffName?: string | null;
}) {
  return (
    <div id="receipt-print" className="receipt-paper mx-auto w-full max-w-[320px] px-5 py-6 text-[#5C4A3A]">
      <div className="flex flex-col items-center text-center">
        <BrandMark size={46} />
        <div className="mt-2 font-serif text-xl font-bold tracking-[0.16em] text-[#5FA0BE]">{store.storeName}</div>
        <div className="mt-1 text-[8px] tracking-[0.18em] text-[#9B8F7E]">HAMSTER SUPPLY & DAILY GOODS</div>
        {store.taxId && <div className="mt-2 text-[9px] text-[#7A6A5A]">統一編號 {store.taxId}</div>}
        {store.phone && <div className="mt-0.5 text-[9px] text-[#7A6A5A]">{store.phone}</div>}
        {store.address && <div className="mt-0.5 text-[9px] leading-4 text-[#7A6A5A]">{store.address}</div>}
      </div>

      <div className="my-4 border-t border-dashed border-[#CFC3B2]" />

      <div className="grid grid-cols-2 gap-y-1 text-[9px] text-[#7A6A5A]">
        <span>單號</span>
        <span className="text-right font-display font-semibold text-[#5C4A3A]">{sale.saleNo}</span>
        <span>時間</span>
        <span className="text-right">{formatDateTime(sale.createdAt ?? new Date())}</span>
        <span>店員</span>
        <span className="text-right">{staffName || sale.staffName || "店員"}</span>
        <span>會員</span>
        <span className="text-right">{sale.customerName || "散客"}</span>
      </div>

      <div className="my-3 border-t border-dashed border-[#CFC3B2]" />

      <div className="space-y-2.5">
        {sale.items.map((item, index) => (
          <div key={`${item.name}-${index}`}>
            <div className="flex items-start justify-between gap-3 text-[10px]">
              <span className="flex-1 leading-4 text-[#5C4A3A]">{item.name}</span>
              <span className="font-display font-semibold tabular-nums">{formatMoney(item.lineTotal)}</span>
            </div>
            <div className="mt-0.5 flex justify-between text-[8px] text-[#B0A090]">
              <span>
                {formatMoney(item.unitPrice)} × {item.quantity}
                {item.discountAmount > 0 ? ` · 折 ${formatMoney(item.discountAmount)}` : ""}
              </span>
            </div>
          </div>
        ))}
      </div>

      <div className="my-3 border-t border-dashed border-[#CFC3B2]" />

      <div className="space-y-1.5 text-[10px]">
        <div className="flex justify-between text-[#7A6A5A]">
          <span>小計</span>
          <span className="font-display tabular-nums">{formatMoney(sale.subtotal)}</span>
        </div>
        {sale.discountAmount > 0 && (
          <div className="flex justify-between text-[#B65749]">
            <span>商品／整單折扣</span>
            <span className="font-display tabular-nums">-{formatMoney(sale.discountAmount)}</span>
          </div>
        )}
        {sale.pointsDiscount > 0 && (
          <div className="flex justify-between text-[#986A1E]">
            <span>點數折抵</span>
            <span className="font-display tabular-nums">-{formatMoney(sale.pointsDiscount)}</span>
          </div>
        )}
        <div className="flex justify-between text-[9px] text-[#B0A090]">
          <span>內含稅額 ({store.taxRate}%)</span>
          <span className="font-display tabular-nums">{formatMoney(sale.taxAmount)}</span>
        </div>
      </div>

      <div className="my-3 border-t-2 border-[#5FA0BE]" />
      <div className="flex items-end justify-between">
        <span className="text-xs font-semibold">應付總額</span>
        <span className="font-display text-[26px] font-extrabold tracking-[-0.04em] tabular-nums text-[#5FA0BE]">{formatMoney(sale.total)}</span>
      </div>

      <div className="mt-3 space-y-1 text-[9px] text-[#7A6A5A]">
        <div className="flex justify-between">
          <span>付款方式</span>
          <span className="font-semibold text-[#5C4A3A]">{paymentLabels[sale.paymentMethod] ?? sale.paymentMethod}</span>
        </div>
        {sale.paymentMethod === "cash" && (
          <>
            <div className="flex justify-between">
              <span>實收現金</span>
              <span className="font-display tabular-nums">{formatMoney(sale.cashReceived)}</span>
            </div>
            <div className="flex justify-between">
              <span>找零</span>
              <span className="font-display font-semibold tabular-nums">{formatMoney(sale.changeDue)}</span>
            </div>
          </>
        )}
        {sale.customerName && (
          <div className="flex justify-between">
            <span>本次獲得點數</span>
            <span className="font-display font-semibold text-[#986A1E]">+{sale.pointsEarned} 點</span>
          </div>
        )}
      </div>

      <div className="my-4 border-t border-dashed border-[#CFC3B2]" />

      <div className="whitespace-pre-line text-center text-[9px] leading-5 text-[#7A6A5A]">
        {store.receiptFooter || "謝謝光臨，歡迎再來。"}
      </div>
      <div className="mt-3 text-center text-[8px] tracking-[0.3em] text-[#B0A090]">🐹 ✦ 🐹</div>
      <div className="mt-2 text-center text-[7px] text-[#C3B9AA]">Powered by 熊星研所 POS</div>
    </div>
  );
}
