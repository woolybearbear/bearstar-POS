import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ArrowDownLeft, Ban, CalendarDays, Eye, Printer, ReceiptText, RotateCcw, Search, SlidersHorizontal, Trash2 } from "lucide-react";
import { EmptyState, MetricCard, PageHeader, SectionCard, StatusBadge } from "@/components/pos/Shared";
import { Receipt } from "@/components/pos/Receipt";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { trpc } from "@/lib/trpc";
import type { SaleDetail } from "@/lib/api-types";
import { formatDate, formatDateTime, formatMoney, formatNumber, formatTime, monthStartInput, paymentLabels, paymentShortLabels, taipeiDateInput } from "@/lib/pos-utils";
import { cn } from "@/lib/utils";

function hasVoidAuditNote(note: string | null | undefined) {
  return note != null && /(?:^|\n\n)作廢原因：[^\r\n]+\n作廢時間：\d{4}-\d{2}-\d{2}T[^\r\n]+\n作廢店員 ID：(?:\d+|未指定)$/.test(note);
}

function ReturnDialog({
  sale,
  open,
  onOpenChange,
  staffId,
}: {
  sale: SaleDetail | null | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  staffId: number | null;
}) {
  const utils = trpc.useUtils();
  const [quantities, setQuantities] = useState<Record<number, number>>({});
  const [restockByItem, setRestockByItem] = useState<Record<number, boolean>>({});
  const [refundMethod, setRefundMethod] = useState<"cash" | "card" | "linepay" | "transfer" | "store_credit">("cash");
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (!open) return;
    setQuantities({});
    setRestockByItem({});
    setReason("");
    setRefundMethod(sale?.paymentMethod ?? "cash");
  }, [open, sale?.id, sale?.paymentMethod]);

  const mutation = trpc.pos.sales.return.useMutation({
    onSuccess: result => {
      toast.success(`退貨 ${result.returnNo} 完成，退款 ${formatMoney(result.total)}`);
      onOpenChange(false);
      setQuantities({});
      setRestockByItem({});
      setReason("");
      if (sale) void utils.pos.sales.get.invalidate({ id: sale.id });
      void utils.pos.sales.list.invalidate();
      void utils.pos.products.list.invalidate();
      void utils.pos.inventory.overview.invalidate();
      void utils.pos.inventory.movements.invalidate();
      void utils.pos.customers.list.invalidate();
      void utils.pos.dashboard.get.invalidate();
      void utils.pos.shifts.current.invalidate();
    },
    onError: error => toast.error(error.message),
  });

  const refundTotal = sale
    ? sale.items.reduce((sum, item) => {
        const qty = quantities[item.id] ?? 0;
        return sum + Math.round((item.lineTotal * qty) / Math.max(1, item.quantity));
      }, 0)
    : 0;

  function submit() {
    if (!sale) return;
    const items = Object.entries(quantities)
      .map(([id, quantity]) => ({ saleItemId: Number(id), quantity, restock: restockByItem[Number(id)] ?? true }))
      .filter(item => item.quantity > 0);
    if (!items.length) return toast.error("請選擇至少一項退貨商品");
    mutation.mutate({ saleId: sale.id, items, refundMethod, reason: reason || undefined });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-[26px] border-[#E8DDD0] bg-[#FFFDF8] sm:max-w-lg thin-scrollbar">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl">辦理退貨</DialogTitle>
          <DialogDescription>{sale?.saleNo} · 原交易 {formatMoney(sale?.total)}</DialogDescription>
        </DialogHeader>
        {sale && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#F5EFE6]">
                  <div className="border-b border-[#F5EFE6] px-4 py-3 text-xs font-semibold text-[#5C4A3A]">選擇退貨商品、數量與庫存處理</div>
                  <div className="divide-y divide-[#F3EDE3] px-4">
                    {sale.items.map(item => {
                      const remaining = item.quantity - item.returnedQty;
                      const quantity = quantities[item.id] ?? 0;
                      return (
                        <div key={item.id} className="py-3">
                          <div className="flex items-center gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-[11px] font-medium text-[#5C4A3A]">{item.productName}</div>
                              <div className="mt-0.5 text-[9px] text-[#B0A090]">購買 {item.quantity} · 已退 {item.returnedQty} · 可退 {remaining}</div>
                            </div>
                            <Input
                              type="number"
                              min={0}
                              max={remaining}
                              value={quantities[item.id] || ""}
                              onChange={event => setQuantities({ ...quantities, [item.id]: Math.max(0, Math.min(remaining, Number(event.target.value) || 0)) })}
                              disabled={remaining <= 0}
                              className="h-8 w-16 text-center font-display text-xs"
                              placeholder="0"
                            />
                            <div className="w-20 text-right font-display text-[11px] font-semibold tabular-nums">{formatMoney(Math.round((item.lineTotal * quantity) / Math.max(1, item.quantity)))}</div>
                          </div>
                          {quantity > 0 && item.productId != null && (
                            <div className="mt-2 flex items-center gap-2">
                              <Label htmlFor={`return-restock-${item.id}`} className="shrink-0 text-[10px] text-[#7A6A5A]">庫存處理</Label>
                              <select
                                id={`return-restock-${item.id}`}
                                value={String(restockByItem[item.id] ?? true)}
                                onChange={event => setRestockByItem({ ...restockByItem, [item.id]: event.target.value === "true" })}
                                className="h-8 min-w-0 flex-1 rounded-md border border-input bg-white px-2 text-[11px] text-[#5C4A3A]"
                              >
                                <option value="true">良品可再售－回補庫存</option>
                                <option value="false">瑕疵／報廢－不回補庫存</option>
                              </select>
                            </div>
                          )}
                        </div>
                      );
                    })}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label>退款方式</Label>
                <select value={refundMethod} onChange={event => setRefundMethod(event.target.value as typeof refundMethod)} className="mt-1.5 flex h-10 w-full rounded-md border border-input bg-white px-3 text-sm">
                  <option value="cash">現金</option>
                  <option value="card">信用卡刷退</option>
                  <option value="linepay">LINE Pay 退款</option>
                  <option value="transfer">銀行轉帳</option>
                  <option value="store_credit">購物金</option>
                </select>
              </div>
              <div>
                <Label>退貨原因</Label>
                <Input value={reason} onChange={event => setReason(event.target.value)} className="mt-1.5" placeholder="尺寸不合、重複購買…" />
              </div>
            </div>

            <div className="flex items-center justify-between rounded-2xl bg-[#FBF1DD] px-4 py-3">
              <div className="text-[11px] text-[#8C641F]">本次退款金額</div>
              <div className="font-display text-xl font-bold tabular-nums text-[#986A1E]">{formatMoney(refundTotal)}</div>
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="outline" className="rounded-full" onClick={() => onOpenChange(false)}>取消</Button>
              <Button onClick={submit} disabled={mutation.isPending || refundTotal <= 0} className="rounded-full bg-[#B65749] px-6 hover:bg-[#A34C40]">{mutation.isPending ? "處理中…" : "確認退貨"}</Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function SaleDetailSheet({
  saleId,
  onClose,
  staffId,
}: {
  saleId: number | null;
  onClose: () => void;
  staffId: number | null;
}) {
  const { data: sale, isLoading } = trpc.pos.sales.get.useQuery({ id: saleId ?? 0 }, { enabled: Boolean(saleId) });
  const { data: settings } = trpc.pos.settings.get.useQuery();
  const utils = trpc.useUtils();
  const [returnOpen, setReturnOpen] = useState(false);
  const [voidOpen, setVoidOpen] = useState(false);
  const [voidReason, setVoidReason] = useState("");
  const [voidConfirmed, setVoidConfirmed] = useState(false);
  const [deleteTestOpen, setDeleteTestOpen] = useState(false);
  const [deleteReason, setDeleteReason] = useState("");
  const [deleteConfirmed, setDeleteConfirmed] = useState(false);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const voidMutation = trpc.pos.sales.void.useMutation({
    onSuccess: result => {
      toast.success(`${result.saleNo} 已作廢，回補庫存 ${formatNumber(result.restockedItems)} 件`);
      setVoidOpen(false);
      setVoidReason("");
      setVoidConfirmed(false);
      if (sale) void utils.pos.sales.get.invalidate({ id: sale.id });
      void utils.pos.sales.list.invalidate();
      void utils.pos.products.list.invalidate();
      void utils.pos.inventory.overview.invalidate();
      void utils.pos.inventory.movements.invalidate();
      void utils.pos.customers.list.invalidate();
      void utils.pos.dashboard.get.invalidate();
      void utils.pos.shifts.current.invalidate();
      void utils.pos.shifts.list.invalidate();
    },
    onError: error => toast.error(error.message),
  });
  const deleteTestMutation = trpc.pos.sales.deleteTest.useMutation({
    onSuccess: result => {
      toast.success(`${result.saleNo} 已永久刪除${result.restockedItems ? `，回補庫存 ${formatNumber(result.restockedItems)} 件` : ""}`);
      setDeleteTestOpen(false);
      setDeleteReason("");
      setDeleteConfirmed(false);
      onClose();
      void utils.pos.sales.list.invalidate();
      void utils.pos.products.list.invalidate();
      void utils.pos.inventory.overview.invalidate();
      void utils.pos.inventory.movements.invalidate();
      void utils.pos.customers.list.invalidate();
      void utils.pos.dashboard.get.invalidate();
      void utils.pos.shifts.current.invalidate();
      void utils.pos.shifts.list.invalidate();
    },
    onError: error => toast.error(error.message),
  });

  const receiptSale = sale
    ? {
        saleNo: sale.saleNo,
        createdAt: sale.createdAt,
        customerName: sale.customer?.name,
        staffName: sale.staffName,
        subtotal: sale.subtotal,
        discountAmount: sale.discountAmount,
        pointsDiscount: sale.pointsDiscount,
        taxAmount: sale.taxAmount,
        total: sale.total,
        paymentMethod: sale.paymentMethod,
        cashReceived: sale.cashReceived,
        changeDue: sale.changeDue,
        pointsEarned: sale.pointsEarned,
        items: sale.items.map(item => ({ name: item.productName, quantity: item.quantity, unitPrice: item.unitPrice, discountAmount: item.discountAmount, lineTotal: item.lineTotal })),
      }
    : null;

  return (
    <>
      <Sheet open={Boolean(saleId)} onOpenChange={open => !open && onClose()}>
        <SheetContent side="right" className="w-full overflow-y-auto border-0 bg-[#FBF8F2] p-0 thin-scrollbar sm:max-w-lg">
          <SheetTitle className="sr-only">交易明細</SheetTitle>
          {isLoading || !sale ? (
            <div className="space-y-4 p-6"><Skeleton className="h-32 rounded-2xl" /><Skeleton className="h-24 rounded-2xl" /><Skeleton className="h-48 rounded-2xl" /></div>
          ) : (
            <>
              <div className="bg-[#5FA0BE] px-6 pb-6 pt-7 text-[#FFFDF8]">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-[10px] tracking-[0.16em] text-[#D8EBF5]">SALE RECEIPT</div>
                    <div className="mt-1 font-display text-xl font-bold">{sale.saleNo}</div>
                    <div className="mt-1 text-[11px] text-[#EAF4FA]">{formatDateTime(sale.createdAt)} · {sale.staffName}</div>
                  </div>
                  <StatusBadge status={sale.status} className="border-white/20 bg-white/10 text-white" />
                </div>
                <div className="mt-5 flex items-end justify-between">
                  <div><div className="text-[10px] text-[#D8EBF5]">實收金額</div><div className="font-display text-3xl font-extrabold tabular-nums">{formatMoney(sale.total)}</div></div>
                  <div className="text-right text-[10px] text-[#EAF4FA]">{paymentLabels[sale.paymentMethod]}</div>
                </div>
              </div>

              <div className="space-y-4 p-5">
                <div className="grid grid-cols-2 gap-3 rounded-2xl border border-[#E8DDD0] bg-[#FFFDF8] p-4 text-[11px]">
                  <div><div className="text-[#B0A090]">會員</div><div className="mt-1 font-medium text-[#5C4A3A]">{sale.customer?.name || "散客"}</div></div>
                  <div><div className="text-[#B0A090]">載具／備註</div><div className="mt-1 font-medium text-[#5C4A3A]">{sale.note || "—"}</div></div>
                  <div><div className="text-[#B0A090]">折扣合計</div><div className="mt-1 font-medium text-[#5C4A3A]">{formatMoney(sale.discountAmount)}</div></div>
                  <div><div className="text-[#B0A090]">點數折抵</div><div className="mt-1 font-medium text-[#5C4A3A]">{formatMoney(sale.pointsDiscount)}</div></div>
                </div>

                <div className="rounded-2xl border border-[#E8DDD0] bg-[#FFFDF8]">
                  <div className="border-b border-[#F5EFE6] px-4 py-3 text-xs font-semibold text-[#5C4A3A]">商品明細</div>
                  <div className="divide-y divide-[#F3EDE3] px-4">
                    {sale.items.map(item => (
                      <div key={item.id} className="flex items-center gap-3 py-3">
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[11px] font-medium text-[#5C4A3A]">{item.productName}</div>
                          <div className="mt-0.5 text-[9px] text-[#B0A090]">{formatMoney(item.unitPrice)} × {item.quantity}{item.returnedQty > 0 ? ` · 已退 ${item.returnedQty}` : ""}</div>
                        </div>
                        <div className="text-right">
                          <div className="font-display text-xs font-semibold tabular-nums">{formatMoney(item.lineTotal)}</div>
                          {item.discountAmount > 0 && <div className="text-[8px] text-[#B65749]">折 {formatMoney(item.discountAmount)}</div>}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="space-y-1.5 border-t border-[#F5EFE6] px-4 py-3 text-[10px]">
                    <div className="flex justify-between text-[#7A6A5A]"><span>小計</span><span className="font-display tabular-nums">{formatMoney(sale.subtotal)}</span></div>
                    <div className="flex justify-between text-[#7A6A5A]"><span>內含稅額</span><span className="font-display tabular-nums">{formatMoney(sale.taxAmount)}</span></div>
                    <div className="flex justify-between font-semibold text-[#5C4A3A]"><span>總額</span><span className="font-display text-sm tabular-nums">{formatMoney(sale.total)}</span></div>
                  </div>
                </div>

                {sale.returns.length > 0 && (
                  <div className="rounded-2xl border border-[#EBCFC8] bg-[#FFF9F7]">
                    <div className="border-b border-[#F5E3DE] px-4 py-3 text-xs font-semibold text-[#B65749]">退貨紀錄</div>
                    <div className="divide-y divide-[#F5E3DE] px-4">
                      {sale.returns.map(item => (
                        <div key={item.id} className="flex items-center justify-between gap-3 py-3">
                          <div>
                            <div className="font-display text-[11px] font-semibold text-[#5C4A3A]">{item.returnNo}</div>
                            <div className="mt-0.5 text-[9px] text-[#B0A090]">{formatDateTime(item.createdAt)} · {paymentLabels[item.refundMethod]}</div>
                            {item.items.map(line => {
                              const saleItem = sale.items.find(saleItem => saleItem.id === line.saleItemId);
                              const productName = saleItem?.productName ?? "退貨商品";
                              const inventoryNote = saleItem?.productId == null ? "非庫存明細，未變動庫存" : line.restock ? "已回補庫存" : "瑕疵／報廢，未回補";
                              return <div key={line.id} className="mt-0.5 text-[9px] text-[#7A6A5A]">{productName} × {line.quantity} · {inventoryNote}</div>;
                            })}
                          </div>
                          <div className="font-display text-xs font-bold tabular-nums text-[#B65749]">-{formatMoney(item.total)}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" className="flex-1 rounded-full border-[#E8DDD0]" onClick={() => setReceiptOpen(true)}><Printer className="size-4" />列印收據</Button>
                  {sale.status === "completed" && sale.returns.length === 0 && (
                    <Button variant="outline" className="flex-1 rounded-full border-[#EBCFC8] text-[#AD5548] hover:bg-[#F9E7E2] hover:text-[#923F35]" onClick={() => { setVoidReason(""); setVoidConfirmed(false); setVoidOpen(true); }}>
                      <Ban className="size-4" />作廢交易
                    </Button>
                  )}
                  {(sale.status === "completed" || (sale.status === "void" && hasVoidAuditNote(sale.note))) && sale.returns.length === 0 && (
                    <Button variant="outline" className="flex-1 rounded-full border-[#EBCFC8] text-[#923F35] hover:bg-[#F9E7E2]" onClick={() => { setDeleteReason(""); setDeleteConfirmed(false); setDeleteTestOpen(true); }}>
                      <Trash2 className="size-4" />刪除測試單
                    </Button>
                  )}
                  <Button
                    className="flex-1 rounded-full bg-[#B65749] hover:bg-[#A34C40]"
                    disabled={sale.status === "refunded" || sale.status === "void"}
                    onClick={() => setReturnOpen(true)}
                  >
                    <RotateCcw className="size-4" />辦理退貨
                  </Button>
                </div>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      <ReturnDialog sale={sale} open={returnOpen} onOpenChange={setReturnOpen} staffId={staffId} />

      <Dialog open={voidOpen} onOpenChange={open => { setVoidOpen(open); if (!open) { setVoidReason(""); setVoidConfirmed(false); } }}>
        <DialogContent className="rounded-[26px] border-[#E8DDD0] bg-[#FFFDF8] sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif text-2xl text-[#AD5548]">作廢交易</DialogTitle>
            <DialogDescription>{sale?.saleNo} · {formatMoney(sale?.total)}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#EBCFC8] bg-[#FFF3EF] p-4 text-[11px] leading-5 text-[#923F35]">
              作廢會保留交易單據與原因紀錄、回補庫存、沖回會員消費與可用點數，並從營收統計排除。若這筆交易已實際收款，請取消作廢並使用退貨退款流程。
            </div>
            <div>
              <Label htmlFor="void-reason">作廢原因（必填）</Label>
              <Input id="void-reason" value={voidReason} onChange={event => setVoidReason(event.target.value)} maxLength={1000} className="mt-1.5" placeholder="例如：測試訂單、誤按結帳…" />
            </div>
            <label className="flex cursor-pointer items-start gap-2 rounded-xl bg-[#FBF8F2] p-3 text-[11px] leading-5 text-[#6F5E4D]">
              <input type="checkbox" checked={voidConfirmed} onChange={event => setVoidConfirmed(event.target.checked)} className="mt-1 accent-[#AD5548]" />
              <span>我確認這筆交易尚未實際收款，且沒有辦理過退貨。</span>
            </label>
            <div className="flex justify-end gap-2">
              <Button variant="outline" className="rounded-full" onClick={() => setVoidOpen(false)}>取消</Button>
              <Button
                className="rounded-full bg-[#B65749] px-6 hover:bg-[#A34C40]"
                disabled={!voidReason.trim() || !voidConfirmed || voidMutation.isPending || !sale}
                onClick={() => sale && voidMutation.mutate({ saleId: sale.id, reason: voidReason.trim(), confirmUnpaid: true })}
              >
                {voidMutation.isPending ? "處理中…" : "確認作廢"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteTestOpen} onOpenChange={open => { setDeleteTestOpen(open); if (!open) { setDeleteReason(""); setDeleteConfirmed(false); } }}>
        <DialogContent className="rounded-[26px] border-[#E8DDD0] bg-[#FFFDF8] sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif text-2xl text-[#923F35]">永久刪除測試單</DialogTitle>
            <DialogDescription>{sale?.saleNo} · {formatMoney(sale?.total)}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#EBCFC8] bg-[#FFF3EF] p-4 text-[11px] leading-5 text-[#923F35]">
              只用於未收款／測試交易。系統無法自動核驗實際收款，請先確認沒有收到款項。交易單據與商品明細會永久移除、無法復原；庫存回補仍會保留異動紀錄以維持帳目一致。已收款交易請取消並使用退貨退款流程。
            </div>
            <div>
              <Label htmlFor="delete-test-reason">刪除原因（必填）</Label>
              <Input id="delete-test-reason" value={deleteReason} onChange={event => setDeleteReason(event.target.value)} maxLength={1000} className="mt-1.5" placeholder="例如：未收款測試單、誤建的測試交易…" />
            </div>
            <label className="flex cursor-pointer items-start gap-2 rounded-xl bg-[#FBF8F2] p-3 text-[11px] leading-5 text-[#6F5E4D]">
              <input type="checkbox" checked={deleteConfirmed} onChange={event => setDeleteConfirmed(event.target.checked)} className="mt-1 accent-[#AD5548]" />
              <span>我確認這是未收款／測試交易、沒有退貨退款，並知悉交易單據與明細將永久刪除。</span>
            </label>
            <div className="flex justify-end gap-2">
              <Button variant="outline" className="rounded-full" onClick={() => setDeleteTestOpen(false)}>取消</Button>
              <Button
                className="rounded-full bg-[#923F35] px-6 hover:bg-[#7E342C]"
                disabled={!deleteReason.trim() || !deleteConfirmed || deleteTestMutation.isPending || !sale}
                onClick={() => sale && deleteTestMutation.mutate({ saleId: sale.id, reason: deleteReason.trim(), confirmUnpaid: true })}
              >
                {deleteTestMutation.isPending ? "刪除中…" : "永久刪除交易"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={receiptOpen} onOpenChange={setReceiptOpen}>
        <DialogContent className="max-h-[94vh] overflow-y-auto rounded-[26px] border-[#E8DDD0] bg-[#FFFDF8] p-4 thin-scrollbar sm:max-w-md">
          <DialogTitle className="sr-only">交易收據</DialogTitle>
          {receiptSale && settings && <Receipt sale={receiptSale} store={settings} staffName={receiptSale.staffName} />}
          <div className="flex gap-2">
            <Button variant="outline" className="flex-1 rounded-full" onClick={() => setReceiptOpen(false)}>關閉</Button>
            <Button className="flex-1 rounded-full bg-[#5FA0BE]" onClick={() => window.print()}><Printer className="size-4" />列印</Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

export default function Sales() {
  const [start, setStart] = useState(monthStartInput());
  const [end, setEnd] = useState(taipeiDateInput());
  const [search, setSearch] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("all");
  const [status, setStatus] = useState("all");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const { data: staff } = trpc.pos.staff.list.useQuery({});
  const staffId = staff?.[0]?.id ?? null;

  const { data: sales, isLoading } = trpc.pos.sales.list.useQuery({ start, end, search, paymentMethod, status, limit: 200 });

  const stats = useMemo(() => {
    const rows = (sales ?? []).filter(sale => sale.status !== "void");
    const revenue = rows.reduce((sum, sale) => sum + sale.total - sale.refundTotal, 0);
    const refunds = rows.reduce((sum, sale) => sum + sale.refundTotal, 0);
    return { revenue, refunds, count: rows.length, average: rows.length ? Math.round(revenue / rows.length) : 0 };
  }, [sales]);

  return (
    <div className="space-y-5 animate-rise">
      <PageHeader
        eyebrow="SALES LEDGER"
        title="每一筆相遇，都有紀錄"
        description="從今天的現金到上個月的信用卡，找到交易、查看明細，必要時也能好好辦理退貨。"
        actions={<div className="flex items-center gap-2 rounded-full border border-[#CFE0D2] bg-[#EAF4FA] px-3 py-2 text-[11px] font-semibold text-[#2C6044]"><ReceiptText className="size-3.5" />共 {formatNumber(sales?.length)} 筆</div>}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="區間營收" value={formatMoney(stats.revenue)} hint="已扣除退貨" icon={ReceiptText} tone="green" />
        <MetricCard label="交易筆數" value={`${formatNumber(stats.count)} 筆`} hint="符合目前篩選" icon={CalendarDays} tone="gold" />
        <MetricCard label="平均客單" value={formatMoney(stats.average)} hint="每筆交易平均" icon={ArrowDownLeft} tone="blue" />
        <MetricCard label="退貨金額" value={formatMoney(stats.refunds)} hint="已回補庫存" icon={RotateCcw} tone={stats.refunds > 0 ? "rose" : "green"} />
      </div>

      <SectionCard>
        <div className="grid gap-3 border-b border-[#F5EFE6] p-4 sm:p-5 lg:grid-cols-[1fr_auto_auto_auto] lg:items-center">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#B0A090]" />
            <Input value={search} onChange={event => setSearch(event.target.value)} placeholder="搜尋單號、會員姓名或手機…" className="h-10 rounded-xl bg-[#FBF8F2] pl-10" />
          </div>
          <div className="flex items-center gap-2">
            <Input type="date" value={start} onChange={event => setStart(event.target.value)} className="h-10 w-[145px] rounded-xl bg-[#FBF8F2] text-[11px]" />
            <span className="text-[10px] text-[#B0A090]">至</span>
            <Input type="date" value={end} onChange={event => setEnd(event.target.value)} className="h-10 w-[145px] rounded-xl bg-[#FBF8F2] text-[11px]" />
          </div>
          <select value={paymentMethod} onChange={event => setPaymentMethod(event.target.value)} className="h-10 rounded-xl border border-input bg-[#FBF8F2] px-3 text-[11px]">
            <option value="all">全部付款</option>
            {Object.entries(paymentShortLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <select value={status} onChange={event => setStatus(event.target.value)} className="h-10 rounded-xl border border-input bg-[#FBF8F2] px-3 text-[11px]">
            <option value="all">全部狀態</option>
            <option value="completed">已完成</option>
            <option value="partially_refunded">部分退貨</option>
            <option value="refunded">已退貨</option>
            <option value="void">已作廢</option>
          </select>
        </div>

        {isLoading ? (
          <div className="space-y-3 p-5">{Array.from({ length: 7 }).map((_, index) => <Skeleton key={index} className="h-16 rounded-xl" />)}</div>
        ) : sales?.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-[#F5EFE6] text-left text-[10px] uppercase tracking-wide text-[#B0A090]">
                  <th className="px-5 py-3 font-medium">單號／時間</th>
                  <th className="px-3 py-3 font-medium">會員</th>
                  <th className="px-3 py-3 font-medium">店員</th>
                  <th className="px-3 py-3 font-medium">付款</th>
                  <th className="px-3 py-3 text-center font-medium">件數</th>
                  <th className="px-3 py-3 text-right font-medium">金額</th>
                  <th className="px-5 py-3 text-right font-medium">狀態／操作</th>
                </tr>
              </thead>
              <tbody>
                {sales.map(sale => (
                  <tr key={sale.id} className="border-b border-[#F3EDE3] hover:bg-[#FBF8F2]/60">
                    <td className="px-5 py-3">
                      <div className="font-display text-[11px] font-semibold text-[#5C4A3A]">{sale.saleNo}</div>
                      <div className="mt-0.5 text-[9px] text-[#B0A090]">{formatDate(sale.createdAt)} {formatTime(sale.createdAt)}</div>
                    </td>
                    <td className="px-3 py-3">
                      <div className="text-[11px] font-medium text-[#5C4A3A]">{sale.customerName || "散客"}</div>
                      {sale.customerPhone && <div className="mt-0.5 font-display text-[9px] text-[#B0A090]">{sale.customerPhone}</div>}
                    </td>
                    <td className="px-3 py-3 text-[11px] text-[#7A6A5A]">{sale.staffName}</td>
                    <td className="px-3 py-3"><span className="rounded-full bg-[#F5EFE6] px-2 py-1 text-[9px] font-medium text-[#7A6A5A]">{paymentShortLabels[sale.paymentMethod]}</span></td>
                    <td className="px-3 py-3 text-center font-display text-[11px] tabular-nums text-[#8B7765]">{sale.itemQuantity}</td>
                    <td className="px-3 py-3 text-right">
                      <div className="font-display text-xs font-bold tabular-nums text-[#5C4A3A]">{formatMoney(sale.total)}</div>
                      {sale.refundTotal > 0 && <div className="text-[9px] text-[#B65749]">退 {formatMoney(sale.refundTotal)}</div>}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <StatusBadge status={sale.status} />
                        <button onClick={() => setSelectedId(sale.id)} className="grid size-8 place-items-center rounded-full text-[#8B7765] hover:bg-[#F5EFE6] hover:text-[#5FA0BE]" aria-label="查看明細"><Eye className="size-3.5" /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon={SlidersHorizontal} title="這個區間沒有交易" description="試試看調整日期或清除搜尋條件。" />
        )}
      </SectionCard>

      <SaleDetailSheet saleId={selectedId} onClose={() => setSelectedId(null)} staffId={staffId} />
    </div>
  );
}
