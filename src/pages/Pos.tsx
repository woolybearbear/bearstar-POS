import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Banknote,
  Barcode,
  Check,
  ChevronRight,
  ChevronUp,
  Landmark,
  Minus,
  Plus,
  PauseCircle,
  ReceiptText,
  Search,
  ShoppingBasket,
  Smartphone,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import { Receipt, type ReceiptSale } from "@/components/pos/Receipt";
import { EmptyState, SectionCard } from "@/components/pos/Shared";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { trpc } from "@/lib/trpc";
import type { CustomerRow, ProductRow, SettingsRow, StaffRow } from "@/lib/api-types";
import { customerTier, formatMoney, formatTime, paymentLabels } from "@/lib/pos-utils";

type CartLine = {
  productId: number;
  name: string;
  sku: string;
  price: number;
  cost: number;
  quantity: number;
  stock: number;
  unit: string;
  discountAmount: number;
  exchangeDifference?: boolean;
  exchangeDescription?: string;
};

type HeldOrder = {
  id: string;
  createdAt: string;
  items: CartLine[];
  customer: CustomerRow | null;
  note: string;
  label: string;
};

type PaymentMethod = "cash" | "linepay" | "transfer";

type Totals = {
  subtotal: number;
  itemDiscount: number;
  orderDiscount: number;
  pointsDiscount: number;
  total: number;
  tax: number;
  pointsEarned: number;
};

const HELD_KEY = "bearstar-held-orders";
const STAFF_KEY = "bearstar-staff-id";

function readHeldOrders(): HeldOrder[] {
  try {
    const raw = localStorage.getItem(HELD_KEY);
    return raw ? (JSON.parse(raw) as HeldOrder[]) : [];
  } catch {
    return [];
  }
}

function paymentIcon(method: PaymentMethod) {
  if (method === "cash") return Banknote;
  if (method === "linepay") return Smartphone;
  return Landmark;
}

function CartPanel({
  cart,
  onQuantity,
  onRemove,
  onLineDiscount,
  onAddExchangeDifference,
  selectedCustomer,
  onChangeCustomer,
  onClearCustomer,
  orderDiscount,
  setOrderDiscount,
  pointsToRedeem,
  setPointsToRedeem,
  settings,
  staff,
  staffId,
  setStaffId,
  note,
  setNote,
  paymentMethod,
  setPaymentMethod,
  cashReceived,
  setCashReceived,
  totals,
  onCheckout,
  onHold,
  checkoutPending,
  shift,
}: {
  cart: CartLine[];
  onQuantity: (productId: number, delta: number) => void;
  onRemove: (productId: number) => void;
  onLineDiscount: (line: CartLine) => void;
  onAddExchangeDifference: (description: string, amount: number) => void;
  selectedCustomer: CustomerRow | null;
  onChangeCustomer: () => void;
  onClearCustomer: () => void;
  orderDiscount: number;
  setOrderDiscount: (value: number) => void;
  pointsToRedeem: number;
  setPointsToRedeem: (value: number) => void;
  settings: SettingsRow | undefined;
  staff: StaffRow[];
  staffId: number | null;
  setStaffId: (value: number | null) => void;
  note: string;
  setNote: (value: string) => void;
  paymentMethod: PaymentMethod;
  setPaymentMethod: (value: PaymentMethod) => void;
  cashReceived: string;
  setCashReceived: (value: string) => void;
  totals: Totals;
  onCheckout: () => void;
  onHold: () => void;
  checkoutPending: boolean;
  shift: { id: number } | null | undefined;
}) {
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [exchangeDialogOpen, setExchangeDialogOpen] = useState(false);
  const [exchangeDescription, setExchangeDescription] = useState("");
  const [exchangeAmount, setExchangeAmount] = useState("");
  const cash = Number(cashReceived) || 0;
  const change = Math.max(0, cash - totals.total);
  const discountableSubtotal = cart.filter(line => !line.exchangeDifference).reduce((sum, line) => sum + line.price * line.quantity, 0);
  const quickCash = useMemo(
    () => [...new Set([totals.total, Math.ceil(totals.total / 100) * 100, 500, 1000, 2000])].filter(value => value >= totals.total).slice(0, 4),
    [totals.total]
  );
  const tier = selectedCustomer ? customerTier(selectedCustomer.totalSpent) : null;
  const canCheckout =
    cart.length > 0 &&
    Boolean(shift) &&
    Boolean(staffId) &&
    (paymentMethod !== "cash" || cash >= totals.total) &&
    totals.total >= 0;

  useEffect(() => {
    if (!cart.length) setCheckoutOpen(false);
  }, [cart.length]);

  function submitExchangeDifference() {
    const amount = Number(exchangeAmount);
    if (!exchangeDescription.trim()) return toast.error("請填寫換入商品說明");
    if (!Number.isInteger(amount) || amount <= 0) return toast.error("補差額需為大於 0 的整數金額");
    onAddExchangeDifference(exchangeDescription.trim(), amount);
    setExchangeDescription("");
    setExchangeAmount("");
    setExchangeDialogOpen(false);
  }

  function discountForRate(rate: number) {
    const targetTotalDiscount = Math.round(discountableSubtotal * (1 - rate));
    return Math.max(0, Math.min(targetTotalDiscount - totals.itemDiscount, discountableSubtotal - totals.itemDiscount));
  }

  function applyQuickDiscount(rate: number) {
    setOrderDiscount(discountForRate(rate));
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#F5EFE6] px-4 py-3.5">
        <div className="flex items-center gap-2">
          <div className="grid size-8 place-items-center rounded-xl bg-[#5FA0BE] text-[#FFFDF8]">
            <ShoppingBasket className="size-4" />
          </div>
          <div>
            <div className="text-sm font-bold text-[#5C4A3A]">本筆結帳</div>
            <div className="text-[10px] text-[#B0A090]">{cart.reduce((sum, line) => sum + line.quantity, 0)} 件商品</div>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => setExchangeDialogOpen(true)} className="flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[10px] font-semibold text-[#5FA0BE] hover:bg-[#EAF4FA]">
            <Plus className="size-3.5" />補差額
          </button>
          {cart.length > 0 && (
            <button onClick={onHold} className="flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[10px] font-semibold text-[#8B7765] hover:bg-[#F5EFE6]">
              <PauseCircle className="size-3.5" />暫存
            </button>
          )}
        </div>
      </div>

      <div className="shrink-0 border-b border-[#F5EFE6] px-4 py-2.5">
        {selectedCustomer ? (
          <div className="flex items-center gap-3 rounded-2xl bg-[#F5EFE6] p-2.5">
            <div className="grid size-9 place-items-center rounded-full bg-[#F2A8BC] text-[11px] font-bold text-[#5C4A3A]">
              {selectedCustomer.name.slice(0, 2)}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="truncate text-xs font-bold text-[#5C4A3A]">{selectedCustomer.name}</span>
                <span className="rounded-full px-1.5 py-0.5 text-[8px] font-bold text-white" style={{ backgroundColor: tier?.color }}>
                  {tier?.name}
                </span>
              </div>
              <div className="mt-0.5 text-[10px] text-[#8B7765]">{selectedCustomer.phone} · {selectedCustomer.points} 點</div>
            </div>
            <button onClick={onClearCustomer} className="grid size-8 place-items-center rounded-full text-[#B0A090] hover:bg-white">
              <X className="size-4" />
            </button>
          </div>
        ) : (
          <button onClick={onChangeCustomer} className="flex w-full items-center gap-3 rounded-2xl border border-dashed border-[#E8DDD0] px-3 py-2.5 text-left transition-colors hover:bg-[#FBF8F2]">
            <div className="grid size-9 place-items-center rounded-full bg-[#EAF4FA] text-[#5FA0BE]">
              <UserRound className="size-4" />
            </div>
            <div className="flex-1">
              <div className="text-xs font-semibold text-[#5C4A3A]">加入會員</div>
              <div className="mt-0.5 text-[10px] text-[#B0A090]">累積點數與回購紀錄</div>
            </div>
            <ChevronRight className="size-4 text-[#B0A090]" />
          </button>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto thin-scrollbar">
        {cart.length ? (
          <div className="divide-y divide-[#F3EDE3] px-4">
            {cart.map(line => (
              <div key={line.productId} className="py-4">
                <div className="flex gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="line-clamp-2 text-sm font-semibold leading-5 text-[#5C4A3A]">{line.name}</div>
                        <div className="mt-1 text-[11px] text-[#8B7765]">
                          {line.exchangeDifference ? `換入商品：${line.exchangeDescription}` : `${line.sku} · ${formatMoney(line.price)} / ${line.unit}`}
                        </div>
                      </div>
                      <button onClick={() => onRemove(line.productId)} aria-label={`移除${line.name}`} className="grid size-9 shrink-0 place-items-center rounded-full text-[#8B7765] hover:bg-[#F9E7E2] hover:text-[#B65749]">
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                    {line.exchangeDifference ? (
                      <div className="mt-3 flex items-center justify-between rounded-xl bg-[#EAF4FA] px-3 py-2">
                        <span className="text-[10px] font-semibold text-[#5FA0BE]">換貨補差額</span>
                        <span className="font-display text-base font-bold tabular-nums text-[#5C4A3A]">{formatMoney(line.price)}</span>
                      </div>
                    ) : (
                      <div className="mt-3 flex items-center justify-between gap-2">
                        <div className="flex items-center rounded-full border border-[#E8DDD0] bg-[#FFFDF8]">
                          <button onClick={() => onQuantity(line.productId, -1)} aria-label={`減少${line.name}數量`} className="grid size-9 place-items-center rounded-full text-[#7A6A5A] hover:bg-[#F5EFE6]">
                            <Minus className="size-4" />
                          </button>
                          <span className="w-8 text-center font-display text-sm font-bold tabular-nums">{line.quantity}</span>
                          <button onClick={() => onQuantity(line.productId, 1)} aria-label={`增加${line.name}數量`} className="grid size-9 place-items-center rounded-full text-[#7A6A5A] hover:bg-[#F5EFE6]">
                            <ChevronUp className="size-4" />
                          </button>
                        </div>
                        <button
                          onClick={() => onLineDiscount(line)}
                          className={`rounded-full px-2.5 py-1.5 text-[10px] font-semibold ${line.discountAmount > 0 ? "bg-[#FBF1DD] text-[#986A1E]" : "text-[#B0A090] hover:bg-[#F5EFE6]"}`}
                        >
                          {line.discountAmount > 0 ? `折扣 -${formatMoney(line.discountAmount)}` : "商品折扣"}
                        </button>
                        <span className="font-display text-base font-bold tabular-nums text-[#5C4A3A]">{formatMoney(line.price * line.quantity - line.discountAmount)}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            compact
            icon={ShoppingBasket}
            title="購物車還是空的"
            description="從左邊挑一件商品，或掃描條碼開始。"
          />
        )}
      </div>

      <div className="shrink-0 border-t border-[#F5EFE6] bg-[#FFFDF8] px-4 py-3">
        <div className="mb-2 flex items-center justify-between gap-3">
          <div>
            <div className="text-[10px] text-[#8B7765]">{cart.reduce((sum, line) => sum + line.quantity, 0)} 件商品 · 應付總額</div>
          </div>
          <span className="font-display text-xl font-extrabold tabular-nums text-[#5FA0BE]">{formatMoney(totals.total)}</span>
        </div>
        <Button
          onClick={() => setCheckoutOpen(true)}
          disabled={!cart.length}
          className="h-11 w-full rounded-2xl bg-[#5FA0BE] text-sm font-bold hover:bg-[#5FA0BE] disabled:bg-[#E8DDD0] disabled:text-[#8B7765]"
        >
          前往結帳
          <ChevronRight className="size-4" />
        </Button>
      </div>

      <Dialog open={checkoutOpen} onOpenChange={setCheckoutOpen}>
        <DialogContent className="flex max-h-[90vh] flex-col overflow-hidden rounded-[24px] border-[#E8DDD0] bg-[#FFFDF8] p-0 sm:max-w-lg">
          <DialogHeader className="shrink-0 border-b border-[#F5EFE6] px-5 py-4 text-left">
            <DialogTitle className="font-serif text-xl text-[#5C4A3A]">結帳設定</DialogTitle>
            <DialogDescription>共 {cart.reduce((sum, line) => sum + line.quantity, 0)} 件商品 · 選擇付款方式並確認金額。</DialogDescription>
          </DialogHeader>

          <div className="min-h-0 overflow-y-auto px-5 py-4 thin-scrollbar">
            <div className="mb-4 flex items-center gap-2">
              <Label className="shrink-0 text-xs text-[#8B7765]">經手店員</Label>
              <select
                value={staffId ?? ""}
                onChange={event => setStaffId(event.target.value ? Number(event.target.value) : null)}
                className="h-10 min-w-0 flex-1 rounded-lg border border-[#E8DDD0] bg-white px-3 text-sm text-[#5C4A3A] outline-none focus:border-[#5FA0BE]"
              >
                <option value="">選擇店員</option>
                {staff.map(person => (
                  <option key={person.id} value={person.id}>{person.name}</option>
                ))}
              </select>
            </div>

            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between text-[#7A6A5A]">
                <span>小計</span>
                <span className="font-display tabular-nums">{formatMoney(totals.subtotal)}</span>
              </div>
              {totals.itemDiscount > 0 && (
                <div className="flex items-center justify-between text-[#B65749]">
                  <span>商品折扣</span>
                  <span className="font-display tabular-nums">-{formatMoney(totals.itemDiscount)}</span>
                </div>
              )}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#7A6A5A]">整單折扣</span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-[#B0A090]">NT$</span>
                    <input
                      type="number"
                      min={0}
                      value={Math.min(orderDiscount, Math.max(0, discountableSubtotal - totals.itemDiscount)) || ""}
                      onChange={event => setOrderDiscount(Math.max(0, Math.min(Number(event.target.value) || 0, discountableSubtotal - totals.itemDiscount)))}
                      placeholder="0"
                      className="h-9 w-24 rounded-md border border-[#E8DDD0] bg-white px-2 text-right font-display text-sm tabular-nums outline-none focus:border-[#5FA0BE]"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {[
                    { label: "95 折", rate: 0.95 },
                    { label: "9 折", rate: 0.9 },
                    { label: "85 折", rate: 0.85 },
                    { label: "8 折", rate: 0.8 },
                  ].map(option => (
                    <button
                      key={option.label}
                      type="button"
                      disabled={discountableSubtotal <= 0}
                      onClick={() => applyQuickDiscount(option.rate)}
                      className="h-8 rounded-lg border border-[#CFE0D2] bg-[#EAF4FA] text-[11px] font-semibold text-[#2C6044] transition-colors hover:bg-[#DDEEF5] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {option.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setOrderDiscount(0)}
                    className="h-8 rounded-lg border border-[#E8DDD0] bg-white text-[11px] font-semibold text-[#7A6A5A] transition-colors hover:bg-[#FBF8F2]"
                  >
                    清除
                  </button>
                </div>
                <p className="text-[10px] leading-4 text-[#B0A090]">以商品原價計算並扣除商品折扣；若商品折扣已超過此折數，整單不再額外折讓。補差額和點數不計入。</p>
              </div>
              {selectedCustomer && (
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#7A6A5A]">點數折抵 <span className="text-xs text-[#B0A090]">({selectedCustomer.points} 點可用)</span></span>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      max={selectedCustomer.points}
                      value={pointsToRedeem || ""}
                      onChange={event => setPointsToRedeem(Math.max(0, Math.min(Number(event.target.value) || 0, selectedCustomer.points)))}
                      placeholder="0"
                      className="h-9 w-24 rounded-md border border-[#E8DDD0] bg-white px-2 text-right font-display text-sm tabular-nums outline-none focus:border-[#5FA0BE]"
                    />
                    <span className="text-xs text-[#B0A090]">點</span>
                  </div>
                </div>
              )}
              {totals.pointsDiscount > 0 && (
                <div className="flex items-center justify-between text-[#986A1E]">
                  <span>點數折抵金額</span>
                  <span className="font-display tabular-nums">-{formatMoney(totals.pointsDiscount)}</span>
                </div>
              )}
            </div>

            <div className="my-4 border-t border-dashed border-[#E8DDD0]" />
            <div className="flex items-end justify-between">
              <span className="text-sm font-semibold text-[#5C4A3A]">應付總額</span>
              <span className="font-display text-3xl font-extrabold tracking-[-0.05em] tabular-nums text-[#5FA0BE]">{formatMoney(totals.total)}</span>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2">
              {(["cash", "linepay", "transfer"] as PaymentMethod[]).map(method => {
                const Icon = paymentIcon(method);
                return (
                  <button
                    key={method}
                    onClick={() => {
                      setPaymentMethod(method);
                      if (method !== "cash") setCashReceived(String(totals.total));
                    }}
                    aria-pressed={paymentMethod === method}
                    className={`flex min-h-16 flex-col items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-xs font-semibold transition-all ${
                      paymentMethod === method
                        ? "border-[#5FA0BE] bg-[#EAF4FA] text-[#5FA0BE]"
                        : "border-[#E8DDD0] text-[#8B7765] hover:bg-[#FBF8F2]"
                    }`}
                  >
                    <Icon className="size-5" strokeWidth={1.8} />
                    {paymentLabels[method]}
                  </button>
                );
              })}
            </div>

            {paymentMethod === "linepay" && (
              <p className="mt-3 text-xs text-[#8B7765]">
                店家手續費 {(settings?.linePayFeeRateBps ?? 231) / 100}%（由店家負擔，不加到顧客應付金額）
              </p>
            )}

            {paymentMethod === "cash" && (
              <div className="mt-4 rounded-xl bg-[#FBF8F2] p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm text-[#7A6A5A]">實收現金</span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-[#B0A090]">NT$</span>
                    <input
                      type="number"
                      min={0}
                      value={cashReceived}
                      onChange={event => setCashReceived(event.target.value)}
                      className="h-10 w-28 rounded-md border border-[#E8DDD0] bg-white px-2 text-right font-display text-sm font-semibold tabular-nums outline-none focus:border-[#5FA0BE]"
                    />
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {quickCash.map(value => (
                    <button key={value} onClick={() => setCashReceived(String(value))} className="rounded-full border border-[#E8DDD0] bg-white px-3 py-1.5 font-display text-xs font-semibold text-[#5E554A] hover:border-[#5FA0BE]">
                      {value}
                    </button>
                  ))}
                </div>
                <div className="mt-3 flex items-center justify-between text-sm">
                  <span className="text-[#7A6A5A]">找零</span>
                  <span className="font-display font-bold tabular-nums text-[#5FA0BE]">{formatMoney(change)}</span>
                </div>
              </div>
            )}

            <div className="mt-4">
              <Input
                value={note}
                onChange={event => setNote(event.target.value)}
                placeholder="訂單備註（選填）"
                className="h-10 rounded-lg border-[#E8DDD0] bg-white text-sm placeholder:text-[#B0A090]"
              />
            </div>

            {!shift && (
              <div className="mt-3 rounded-xl bg-[#FBF1DD] px-3 py-2 text-xs leading-5 text-[#8C641F]">
                目前尚未開班，請先到「現金班次」開班，才能完成結帳。
              </div>
            )}
          </div>

          <div className="shrink-0 border-t border-[#F5EFE6] bg-[#FFFDF8] px-5 py-4">
            {paymentMethod === "cash" && cash > 0 && cash < totals.total && (
              <p className="mb-2 text-center text-xs font-medium text-[#B65749]">實收現金還差 {formatMoney(totals.total - cash)}</p>
            )}
            {selectedCustomer && totals.pointsEarned > 0 && (
              <p className="mb-2 text-center text-xs text-[#986A1E]">完成後可為 {selectedCustomer.name} 累積 {totals.pointsEarned} 點</p>
            )}
            <Button
              onClick={onCheckout}
              disabled={!canCheckout || checkoutPending}
              className="h-12 w-full rounded-2xl bg-[#5FA0BE] text-sm font-bold shadow-[0_12px_24px_-16px_rgba(33,78,59,0.8)] hover:bg-[#5FA0BE] disabled:bg-[#E8DDD0] disabled:text-[#8B7765]"
            >
              {checkoutPending ? "正在完成交易…" : `完成結帳 · ${formatMoney(totals.total)}`}
              {!checkoutPending && <Check className="size-4" />}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={exchangeDialogOpen} onOpenChange={setExchangeDialogOpen}>
        <DialogContent className="rounded-[24px] border-[#E8DDD0] bg-[#FFFDF8] sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl text-[#5C4A3A]">換貨補差額</DialogTitle>
            <DialogDescription>記錄尚未建檔的換入商品與顧客需補繳的差額，不會扣除商品庫存。</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label htmlFor="exchange-difference-description" className="text-[11px] text-[#7A6A5A]">換入商品說明</Label>
              <Input id="exchange-difference-description" value={exchangeDescription} onChange={event => setExchangeDescription(event.target.value)} maxLength={120} placeholder="例如：尚未建檔的外出籠" className="mt-1 h-10 rounded-lg border-[#E8DDD0] bg-white" />
            </div>
            <div>
              <Label htmlFor="exchange-difference-amount" className="text-[11px] text-[#7A6A5A]">顧客補繳差額（NT$）</Label>
              <Input id="exchange-difference-amount" type="number" min={1} step={1} value={exchangeAmount} onChange={event => setExchangeAmount(event.target.value)} placeholder="輸入差額" className="mt-1 h-10 rounded-lg border-[#E8DDD0] bg-white font-display tabular-nums" />
            </div>
          </div>
          <p className="text-[10px] leading-5 text-[#8B7765]">此明細只記錄差額與商品說明，不新增商品，也不變更新舊商品庫存。</p>
          <div className="flex gap-2">
            <Button variant="outline" className="flex-1 rounded-full" onClick={() => setExchangeDialogOpen(false)}>取消</Button>
            <Button className="flex-1 rounded-full bg-[#5FA0BE]" onClick={submitExchangeDifference}>加入本筆結帳</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function Pos() {
  const [cart, setCart] = useState<CartLine[]>([]);
  const [search, setSearch] = useState("");
  const [barcode, setBarcode] = useState("");
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [variantOptions, setVariantOptions] = useState<ProductRow[] | null>(null);
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerRow | null>(null);
  const [customerOpen, setCustomerOpen] = useState(false);
  const [customerSearch, setCustomerSearch] = useState("");
  const [newCustomer, setNewCustomer] = useState({ name: "", phone: "", birthday: "" });
  const [showNewCustomer, setShowNewCustomer] = useState(false);
  const [orderDiscount, setOrderDiscount] = useState(0);
  const [pointsToRedeem, setPointsToRedeem] = useState(0);
  const [staffId, setStaffId] = useState<number | null>(() => {
    const saved = localStorage.getItem(STAFF_KEY);
    return saved ? Number(saved) : null;
  });
  const [note, setNote] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [cashReceived, setCashReceived] = useState("");
  const [discountLine, setDiscountLine] = useState<CartLine | null>(null);
  const [discountDraft, setDiscountDraft] = useState(0);
  const [lastSale, setLastSale] = useState<(ReceiptSale & { staffName?: string | null }) | null>(null);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [heldOpen, setHeldOpen] = useState(false);
  const [heldOrders, setHeldOrders] = useState<HeldOrder[]>(() => readHeldOrders());

  const utils = trpc.useUtils();
  const { data: products, isLoading: productsLoading } = trpc.pos.products.list.useQuery({ status: "active" });
  const { data: categories } = trpc.pos.categories.list.useQuery();
  const { data: staff } = trpc.pos.staff.list.useQuery({});
  const { data: settings } = trpc.pos.settings.get.useQuery();
  const { data: shift } = trpc.pos.shifts.current.useQuery();
  const { data: customerResults } = trpc.pos.customers.list.useQuery(
    { search: customerSearch },
    { enabled: customerOpen }
  );

  useEffect(() => {
    if (staffId) {
      localStorage.setItem(STAFF_KEY, String(staffId));
      return;
    }
    if (staff?.length) {
      setStaffId(staff[0].id);
    }
  }, [staff, staffId]);

  useEffect(() => {
    if (!selectedCustomer) setPointsToRedeem(0);
  }, [selectedCustomer]);

  const filteredProducts = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (products ?? []).filter(product => {
      const categoryMatch = !categoryId || product.categoryId === categoryId;
      const termMatch =
        !term ||
        product.name.toLowerCase().includes(term) ||
        (product.brand ?? "").toLowerCase().includes(term) ||
        (product.variantName ?? "").toLowerCase().includes(term) ||
        product.sku.toLowerCase().includes(term) ||
        (product.barcode ?? "").toLowerCase().includes(term);
      return categoryMatch && termMatch;
    });
  }, [products, search, categoryId]);

  const catalogGroups = useMemo(() => {
    const matchingGroupIds = new Set(filteredProducts.map(product => product.variantGroupId ?? `product-${product.id}`));
    const matchingProducts = (products ?? []).filter(product => {
      const groupId = product.variantGroupId ?? `product-${product.id}`;
      return matchingGroupIds.has(groupId) && (!categoryId || product.categoryId === categoryId);
    });
    const groups = new Map<string, ProductRow[]>();
    matchingProducts.forEach(product => {
      const groupId = product.variantGroupId ?? `product-${product.id}`;
      const group = groups.get(groupId) ?? [];
      group.push(product);
      groups.set(groupId, group);
    });
    return Array.from(groups.values())
      .map(group => group.sort((a, b) => Number(a.stock <= 0) - Number(b.stock <= 0)))
      .sort((a, b) => Number(a.every(product => product.stock <= 0)) - Number(b.every(product => product.stock <= 0)));
  }, [products, filteredProducts, categoryId]);

  const subtotal = cart.reduce((sum, line) => sum + line.price * line.quantity, 0);
  const discountableSubtotal = cart.filter(line => !line.exchangeDifference).reduce((sum, line) => sum + line.price * line.quantity, 0);
  const itemDiscount = cart.reduce((sum, line) => sum + line.discountAmount, 0);
  const safeOrderDiscount = Math.max(0, Math.min(orderDiscount, discountableSubtotal - itemDiscount));
  const maxPoints = selectedCustomer ? Math.min(selectedCustomer.points, Math.floor((discountableSubtotal - itemDiscount - safeOrderDiscount) / Math.max(1, settings?.pointsValue ?? 1))) : 0;
  const safePoints = Math.max(0, Math.min(pointsToRedeem, maxPoints));
  const pointsDiscount = safePoints * (settings?.pointsValue ?? 1);
  const total = Math.max(0, subtotal - itemDiscount - safeOrderDiscount - pointsDiscount);
  const tax = settings ? Math.round(total - total / (1 + settings.taxRate / 100)) : 0;
  const pointsEarned = selectedCustomer ? Math.floor(total / Math.max(1, settings?.pointsRate ?? 100)) : 0;
  const totals: Totals = {
    subtotal,
    itemDiscount,
    orderDiscount: safeOrderDiscount,
    pointsDiscount,
    total,
    tax,
    pointsEarned,
  };

  function addProduct(product: ProductRow) {
    const displayName = product.variantName ? `${product.name} · ${product.variantName}` : product.name;
    if (!product.active) {
      toast.error("這項商品目前未上架");
      return;
    }
    if (product.stock <= 0) {
      toast.error(`「${displayName}」目前缺貨`);
      return;
    }
    setCart(current => {
      const existing = current.find(line => line.productId === product.id);
      if (existing) {
        if (existing.quantity >= product.stock) {
          toast.error(`「${displayName}」只剩 ${product.stock} ${product.unit}`);
          return current;
        }
        return current.map(line => (line.productId === product.id ? { ...line, quantity: line.quantity + 1 } : line));
      }
      return [
        ...current,
        {
          productId: product.id,
          name: displayName,
          sku: product.sku,
          price: product.price,
          cost: product.cost,
          quantity: 1,
          stock: product.stock,
          unit: product.unit,
          discountAmount: 0,
        },
      ];
    });
    toast.success(`已加入「${displayName}」`, { duration: 1200 });
  }

  function addExchangeDifference(description: string, amount: number) {
    setCart(current => {
      const nextCustomId = Math.min(0, ...current.map(line => line.productId)) - 1;
      return [...current, {
        productId: nextCustomId,
        name: "換貨補差額",
        exchangeDifference: true,
        exchangeDescription: description,
        sku: "EXCHANGE-DIFF",
        price: amount,
        cost: 0,
        quantity: 1,
        stock: 1,
        unit: "筆",
        discountAmount: 0,
      }];
    });
    toast.success(`已加入換貨補差額 ${formatMoney(amount)}`);
  }

  function handleBarcode() {
    const term = barcode.trim().toLowerCase();
    if (!term) return;
    const product = products?.find(item => (item.barcode ?? "").toLowerCase() === term || item.sku.toLowerCase() === term);
    if (!product) {
      toast.error("找不到這個條碼，請確認商品資料");
      return;
    }
    addProduct(product);
    setBarcode("");
  }

  function updateQuantity(productId: number, delta: number) {
    setCart(current =>
      current
        .map(line => {
          if (line.productId !== productId) return line;
          const next = Math.min(line.stock, Math.max(1, line.quantity + delta));
          return { ...line, quantity: next };
        })
        .filter(line => line.quantity > 0)
    );
  }

  function removeLine(productId: number) {
    setCart(current => current.filter(line => line.productId !== productId));
  }

  function openLineDiscount(line: CartLine) {
    setDiscountLine(line);
    setDiscountDraft(line.discountAmount);
  }

  function applyLineDiscount() {
    if (!discountLine) return;
    const max = discountLine.price * discountLine.quantity;
    const value = Math.max(0, Math.min(discountDraft, max));
    setCart(current => current.map(line => (line.productId === discountLine.productId ? { ...line, discountAmount: value } : line)));
    setDiscountLine(null);
    toast.success("商品折扣已更新");
  }

  const checkoutMutation = trpc.pos.sales.checkout.useMutation({
    onSuccess: sale => {
      const staffName = staff?.find(person => person.id === staffId)?.name;
      setLastSale({ ...sale, staffName });
      setCart([]);
      setSelectedCustomer(null);
      setOrderDiscount(0);
      setPointsToRedeem(0);
      setNote("");
      setPaymentMethod("cash");
      setCashReceived("");
      setMobileCartOpen(false);
      void utils.pos.dashboard.get.invalidate();
      void utils.pos.products.list.invalidate();
      void utils.pos.sales.list.invalidate();
      void utils.pos.shifts.current.invalidate();
      void utils.pos.customers.list.invalidate();
      toast.success("結帳完成，辛苦了");
    },
    onError: error => toast.error(error.message),
  });

  function handleCheckout() {
    if (!shift) {
      toast.error("請先開班再結帳");
      return;
    }
    if (!staffId) {
      toast.error("請選擇經手店員");
      return;
    }
    if (!cart.length) {
      toast.error("購物車是空的");
      return;
    }
    if (paymentMethod === "cash" && (Number(cashReceived) || 0) < total) {
      toast.error("實收現金不足");
      return;
    }
    checkoutMutation.mutate({
      items: cart.filter(line => !line.exchangeDifference).map(line => ({ productId: line.productId, quantity: line.quantity, discountAmount: line.discountAmount })),
      exchangeDifferences: cart.filter(line => line.exchangeDifference).map(line => ({ description: line.exchangeDescription ?? "", amount: line.price })),
      customerId: selectedCustomer?.id ?? null,
      discountAmount: safeOrderDiscount,
      pointsToRedeem: safePoints,
      paymentMethod,
      cashReceived: paymentMethod === "cash" ? Number(cashReceived) : total,
      note,
    });
  }

  function holdOrder() {
    if (!cart.length) return;
    const order: HeldOrder = {
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      items: cart,
      customer: selectedCustomer,
      note,
      label: selectedCustomer?.name || "現場客",
    };
    const next = [order, ...heldOrders];
    setHeldOrders(next);
    localStorage.setItem(HELD_KEY, JSON.stringify(next));
    setCart([]);
    setSelectedCustomer(null);
    setNote("");
    setMobileCartOpen(false);
    toast.success("訂單已暫存，隨時可以取回");
  }

  function restoreOrder(order: HeldOrder) {
    setCart(order.items);
    setSelectedCustomer(order.customer);
    setNote(order.note);
    setHeldOrders(current => {
      const next = current.filter(item => item.id !== order.id);
      localStorage.setItem(HELD_KEY, JSON.stringify(next));
      return next;
    });
    setHeldOpen(false);
    toast.success("已取回暫存訂單");
  }

  function deleteHeld(id: string) {
    setHeldOrders(current => {
      const next = current.filter(item => item.id !== id);
      localStorage.setItem(HELD_KEY, JSON.stringify(next));
      return next;
    });
  }

  const createCustomerMutation = trpc.pos.customers.create.useMutation({
    onSuccess: customer => {
      setSelectedCustomer(customer);
      setCustomerOpen(false);
      setShowNewCustomer(false);
      setNewCustomer({ name: "", phone: "", birthday: "" });
      void utils.pos.customers.list.invalidate();
      toast.success("會員建立完成");
    },
    onError: error => toast.error(error.message),
  });

  const cartPanelProps = {
    cart,
    onQuantity: updateQuantity,
    onRemove: removeLine,
    onLineDiscount: openLineDiscount,
    onAddExchangeDifference: addExchangeDifference,
    selectedCustomer,
    onChangeCustomer: () => setCustomerOpen(true),
    onClearCustomer: () => setSelectedCustomer(null),
    orderDiscount,
    setOrderDiscount,
    pointsToRedeem: safePoints,
    setPointsToRedeem,
    settings,
    staff: staff ?? [],
    staffId,
    setStaffId,
    note,
    setNote,
    paymentMethod,
    setPaymentMethod,
    cashReceived,
    setCashReceived,
    totals,
    onCheckout: handleCheckout,
    onHold: holdOrder,
    checkoutPending: checkoutMutation.isPending,
    shift,
  };

  return (
    <div className="flex min-h-0 flex-col gap-3 animate-rise lg:h-full">
      <div className="flex shrink-0 items-center justify-between gap-3 rounded-2xl border border-[#E8DDD0] bg-[#FFFDF8] px-4 py-2.5 shadow-sm">
        <div className="min-w-0">
          <div className="text-sm font-bold text-[#5C4A3A]">快速收銀 <span className="ml-1 font-normal text-[#8B7765]">· 點選商品即可加入</span></div>
          <div className="hidden text-[10px] text-[#B0A090] sm:block">搜尋、掃碼或用分類篩選；右側確認品項與結帳</div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button variant="outline" className="h-9 rounded-full border-[#E8DDD0] bg-[#FFFDF8] px-3" onClick={() => setHeldOpen(true)}>
            <PauseCircle className="size-4" /> 暫存
            {heldOrders.length > 0 && <span className="ml-1 rounded-full bg-[#F5C842] px-1.5 py-0.5 text-[9px] font-bold text-[#5C4A3A]">{heldOrders.length}</span>}
          </Button>
          <div className="hidden items-center gap-2 rounded-full border border-[#CFE0D2] bg-[#EAF4FA] px-3 py-2 text-[11px] font-semibold text-[#2C6044] sm:flex">
            <span className="size-1.5 animate-soft-pulse rounded-full bg-[#4E9B65]" />
            {shift ? `${shift.staffName} 的班次進行中` : "尚未開班"}
          </div>
        </div>
      </div>

      <div className="grid min-h-0 gap-3 lg:flex-1 lg:grid-cols-[minmax(0,1fr)_340px] lg:grid-rows-[minmax(0,1fr)]">
        <div className="flex min-h-0 flex-col gap-3">
          <SectionCard className="overflow-hidden">
            <div className="p-3">
              <div className="flex flex-col gap-3 xl:flex-row">
                <div className="relative flex-1">
                  <Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#B0A090]" />
                  <Input
                    value={search}
                    onChange={event => setSearch(event.target.value)}
                    placeholder="搜尋商品、品牌、SKU 或條碼…"
                    className="h-10 rounded-xl border-[#E8DDD0] bg-[#FBF8F2] pl-10 text-sm placeholder:text-[#B0A090] focus-visible:ring-[#5FA0BE]/20"
                  />
                </div>
                <div className="relative xl:w-[280px]">
                  <Barcode className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#5FA0BE]" />
                  <Input
                    value={barcode}
                    onChange={event => setBarcode(event.target.value)}
                    onKeyDown={event => {
                      if (event.key === "Enter") handleBarcode();
                    }}
                    placeholder="掃描條碼後按 Enter"
                    className="h-10 rounded-xl border-[#5FA0BE]/25 bg-[#EAF4FA]/60 pl-10 font-display text-sm placeholder:font-sans placeholder:text-[#8B7765] focus-visible:ring-[#5FA0BE]/20"
                  />
                </div>
              </div>

              <div className="mt-2 flex items-center gap-2">
                <Label htmlFor="pos-category-filter" className="shrink-0 text-[10px] font-semibold text-[#8B7765]">商品分類</Label>
                <select
                  id="pos-category-filter"
                  value={categoryId ?? ""}
                  onChange={event => setCategoryId(event.target.value ? Number(event.target.value) : null)}
                  className="h-9 min-w-0 flex-1 rounded-xl border border-[#E8DDD0] bg-[#FFFDF8] px-3 text-xs text-[#5C4A3A] outline-none focus:border-[#5FA0BE]"
                >
                  <option value="">全部分類</option>
                  {categories?.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
                </select>
              </div>
            </div>
          </SectionCard>

          {productsLoading ? (
            <div className="grid min-h-0 content-start gap-2 overflow-y-auto pb-1 thin-scrollbar sm:grid-cols-2 lg:flex-1 lg:grid-cols-[repeat(auto-fill,minmax(155px,1fr))]">
              {Array.from({ length: 9 }).map((_, index) => (
                <Skeleton key={index} className="h-[148px] rounded-2xl" />
              ))}
            </div>
          ) : filteredProducts.length ? (
            <div className="grid min-h-0 content-start gap-2 overflow-y-auto pb-1 thin-scrollbar sm:grid-cols-2 lg:flex-1 lg:grid-cols-[repeat(auto-fill,minmax(155px,1fr))]">
              {catalogGroups.map(group => {
                const product = group[0];
                const hasVariants = Boolean(product.variantGroupId) && group.length > 1;
                const out = group.every(option => option.stock <= 0);
                const availableVariants = group.filter(option => option.stock > 0).length;
                const prices = group.map(option => option.price);
                const minPrice = Math.min(...prices);
                const maxPrice = Math.max(...prices);
                const priceLabel = minPrice === maxPrice
                  ? formatMoney(minPrice)
                  : `NT$${minPrice.toLocaleString("zh-TW")}–${maxPrice.toLocaleString("zh-TW")}`;
                return (
                  <button
                    key={product.variantGroupId ?? `product-${product.id}`}
                    onClick={() => hasVariants ? setVariantOptions(group) : addProduct(product)}
                    disabled={out}
                    aria-label={hasVariants ? `選擇${product.name}的規格` : `加入${product.name}`}
                    className={`group relative flex min-h-[154px] flex-col rounded-2xl border bg-[#FFFDF8] p-3 text-left transition-all ${
                      out ? "cursor-not-allowed border-[#F5EFE6] opacity-60" : "border-[#E8DDD0] hover:-translate-y-1 hover:border-[#C9BBA8] hover:shadow-[0_18px_35px_-28px_rgba(33,78,59,0.45)]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="max-w-[70%] truncate rounded-full bg-[#EAF4FA] px-2 py-1 text-[9px] font-semibold text-[#5FA0BE]">{product.categoryName}</span>
                      <span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-semibold leading-none tabular-nums ${out ? "bg-[#F9E7E2] text-[#AD5548]" : "bg-[#EAF4FA] text-[#2C6044]"}`}>
                        {out ? "缺貨" : hasVariants ? `${availableVariants} 款有貨` : `剩 ${product.stock}`}
                      </span>
                    </div>
                    <div className="mt-2 line-clamp-2 min-h-[36px] text-[13px] font-semibold leading-[1.4] text-[#5C4A3A]">{product.name}</div>
                    <div className="mt-1 min-h-[18px] truncate text-[10px] font-semibold leading-[18px] text-[#5FA0BE]">{hasVariants ? `多規格 · ${group.length} 款，點選挑選` : product.sku}</div>
                    <div className="mt-auto flex items-end justify-between pt-2">
                      <div>
                        <div title={priceLabel} className={`whitespace-nowrap font-display font-extrabold tracking-[-0.03em] leading-tight tabular-nums text-[#5FA0BE] ${hasVariants ? "text-[15px]" : "text-lg"}`}>{priceLabel}</div>
                        <div className="mt-0.5 text-[9px] leading-none text-[#B0A090]">/ {product.unit}</div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <SectionCard>
              <EmptyState
                title="找不到符合的商品"
                description="換個關鍵字、清除分類，或到商品管理新增一項。"
                action={<Button variant="outline" onClick={() => { setSearch(""); setCategoryId(null); }}>清除篩選</Button>}
              />
            </SectionCard>
          )}
        </div>

        <aside className="hidden h-full min-h-0 lg:block">
          <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-2xl border border-[#E8DDD0] bg-[#FFFDF8] shadow-[0_16px_38px_-30px_rgba(95,160,190,0.5)]">
            <CartPanel {...cartPanelProps} />
          </div>
        </aside>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E8DDD0] bg-[#FFFDF8]/95 px-4 py-3 backdrop-blur-xl lg:hidden" style={{ paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom))" }}>
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-[10px] text-[#8B7765]">{cart.reduce((sum, line) => sum + line.quantity, 0)} 件 · {selectedCustomer?.name || "散客"}</div>
            <div className="font-display text-xl font-extrabold tabular-nums text-[#5FA0BE]">{formatMoney(total)}</div>
          </div>
          <Button onClick={() => setMobileCartOpen(true)} className="h-11 rounded-full bg-[#5FA0BE] px-5 text-sm">
            查看購物車
            <ChevronRight className="size-4" />
          </Button>
        </div>
        {cart.length > 0 && (
          <div className="mt-2 flex max-w-full gap-1.5 overflow-x-auto pb-0.5 no-scrollbar" aria-label="已加入購物車的商品">
            {cart.map(line => (
              <div key={line.productId} className="flex h-9 max-w-[210px] shrink-0 items-center gap-1 rounded-full border border-[#E8DDD0] bg-white pl-3 pr-1">
                <span className="min-w-0 truncate text-[10px] font-medium text-[#5C4A3A]">{line.name} × {line.quantity}</span>
                <button
                  type="button"
                  onClick={() => removeLine(line.productId)}
                  aria-label={`移除${line.name}`}
                  title={`移除${line.name}`}
                  className="grid size-7 shrink-0 place-items-center rounded-full text-[#8B7765] hover:bg-[#F9E7E2] hover:text-[#B65749]"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <Sheet open={mobileCartOpen} onOpenChange={setMobileCartOpen}>
        <SheetContent side="bottom" className="h-[94vh] rounded-t-[26px] border-0 bg-[#FFFDF8] p-0">
          <SheetTitle className="sr-only">購物車與結帳</SheetTitle>
          <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-[#E8DDD0]" />
          <div className="h-[calc(94vh-16px)] min-h-0">
            <CartPanel {...cartPanelProps} />
          </div>
        </SheetContent>
      </Sheet>

      <Dialog open={Boolean(variantOptions)} onOpenChange={open => !open && setVariantOptions(null)}>
        <DialogContent className="max-h-[82vh] overflow-y-auto rounded-[24px] border-[#E8DDD0] bg-[#FFFDF8] sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl text-[#5C4A3A]">{variantOptions?.[0]?.name ?? "選擇規格"}</DialogTitle>
            <DialogDescription>選擇要加入購物車的規格；各規格價格與庫存分開顯示。</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            {variantOptions?.map(option => {
              const unavailable = option.stock <= 0;
              return (
                <button
                  key={option.id}
                  type="button"
                  disabled={unavailable}
                  onClick={() => { addProduct(option); setVariantOptions(null); }}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-3 text-left transition-colors ${unavailable ? "cursor-not-allowed border-[#F5EFE6] bg-[#FBF8F2] opacity-60" : "border-[#E8DDD0] bg-white hover:border-[#5FA0BE] hover:bg-[#EAF4FA]/50"}`}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-[#5C4A3A]">{option.variantName || option.sku}</span>
                    <span className="mt-0.5 block truncate font-display text-[9px] text-[#B0A090]">SKU {option.sku}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block font-display text-base font-bold tabular-nums text-[#5FA0BE]">{formatMoney(option.price)}</span>
                    <span className={`mt-0.5 block text-[10px] ${unavailable ? "text-[#AD5548]" : "text-[#7A6A5A]"}`}>{unavailable ? "缺貨" : `剩 ${option.stock} ${option.unit}`}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={customerOpen} onOpenChange={setCustomerOpen}>
        <DialogContent className="max-h-[88vh] overflow-hidden rounded-[24px] border-[#E8DDD0] bg-[#FFFDF8] p-0 sm:max-w-lg">
          <DialogHeader className="border-b border-[#F5EFE6] px-5 pb-4 pt-5">
            <DialogTitle className="font-serif text-xl text-[#5C4A3A]">選擇會員</DialogTitle>
            <DialogDescription>綁定會員後可累積點數，也能使用點數折抵。</DialogDescription>
          </DialogHeader>
          <div className="px-5 py-4">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#B0A090]" />
                <Input
                  value={customerSearch}
                  onChange={event => setCustomerSearch(event.target.value)}
                  placeholder="搜尋姓名或手機號碼"
                  className="h-10 rounded-xl bg-[#FBF8F2] pl-9"
                />
              </div>
              <Button variant="outline" className="h-10 rounded-xl border-[#E8DDD0]" onClick={() => setShowNewCustomer(value => !value)}>
                新會員
              </Button>
            </div>

            {showNewCustomer && (
              <div className="mt-3 rounded-2xl border border-[#E8DDD0] bg-[#FBF8F2] p-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <Label className="text-[10px] text-[#7A6A5A]">姓名</Label>
                    <Input value={newCustomer.name} onChange={event => setNewCustomer({ ...newCustomer, name: event.target.value })} className="mt-1 h-9 bg-white" placeholder="陳小滿" />
                  </div>
                  <div>
                    <Label className="text-[10px] text-[#7A6A5A]">手機</Label>
                    <Input value={newCustomer.phone} onChange={event => setNewCustomer({ ...newCustomer, phone: event.target.value })} className="mt-1 h-9 bg-white" placeholder="09xx-xxx-xxx" />
                  </div>
                  <div>
                    <Label className="text-[10px] text-[#7A6A5A]">生日（選填）</Label>
                    <Input type="date" value={newCustomer.birthday} onChange={event => setNewCustomer({ ...newCustomer, birthday: event.target.value })} className="mt-1 h-9 bg-white" />
                  </div>
                  <div className="flex items-end">
                    <Button
                      onClick={() => createCustomerMutation.mutate({ name: newCustomer.name, phone: newCustomer.phone, birthday: newCustomer.birthday || null })}
                      disabled={createCustomerMutation.isPending || !newCustomer.name.trim() || !newCustomer.phone.trim()}
                      className="h-9 w-full rounded-lg bg-[#5FA0BE]"
                    >
                      {createCustomerMutation.isPending ? "建立中…" : "建立並選取"}
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="max-h-[45vh] overflow-y-auto px-5 pb-5 thin-scrollbar">
            {customerResults?.length ? (
              <div className="space-y-2">
                {customerResults.map(customer => {
                  const tier = customerTier(customer.totalSpent);
                  return (
                    <button
                      key={customer.id}
                      onClick={() => {
                        setSelectedCustomer(customer);
                        setCustomerOpen(false);
                        setCustomerSearch("");
                      }}
                      className="flex w-full items-center gap-3 rounded-xl border border-[#F5EFE6] p-3 text-left transition-colors hover:border-[#5FA0BE]/30 hover:bg-[#FBF8F2]"
                    >
                      <div className="grid size-10 place-items-center rounded-full bg-[#F5EFE6] text-xs font-bold text-[#5E554A]">{customer.name.slice(0, 2)}</div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-[#5C4A3A]">{customer.name}</span>
                          <span className="rounded-full px-1.5 py-0.5 text-[8px] font-bold text-white" style={{ backgroundColor: tier.color }}>{tier.name}</span>
                        </div>
                        <div className="mt-0.5 text-[10px] text-[#B0A090]">{customer.phone} · 累積 {formatMoney(customer.totalSpent)}</div>
                      </div>
                      <div className="text-right">
                        <div className="font-display text-sm font-bold tabular-nums text-[#986A1E]">{customer.points}</div>
                        <div className="text-[9px] text-[#B0A090]">點數</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <EmptyState compact icon={UserRound} title="沒有找到會員" description="可以建立新會員，下一次就能快速選取。" />
            )}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(discountLine)} onOpenChange={open => !open && setDiscountLine(null)}>
        <DialogContent className="rounded-[24px] border-[#E8DDD0] bg-[#FFFDF8] sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl">商品折扣</DialogTitle>
            <DialogDescription>{discountLine?.name}</DialogDescription>
          </DialogHeader>
          <div>
            <Label className="text-[11px] text-[#7A6A5A]">折扣金額（NT$）</Label>
            <Input
              type="number"
              min={0}
              max={discountLine ? discountLine.price * discountLine.quantity : 0}
              value={discountDraft || ""}
              onChange={event => setDiscountDraft(Number(event.target.value) || 0)}
              className="mt-1 h-11 font-display text-lg tabular-nums"
            />
            <p className="mt-2 text-[10px] text-[#B0A090]">最多可折抵 {formatMoney(discountLine ? discountLine.price * discountLine.quantity : 0)}</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" className="flex-1 rounded-full" onClick={() => setDiscountLine(null)}>取消</Button>
            <Button className="flex-1 rounded-full bg-[#5FA0BE]" onClick={applyLineDiscount}>套用折扣</Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={heldOpen} onOpenChange={setHeldOpen}>
        <DialogContent className="max-h-[85vh] overflow-hidden rounded-[24px] border-[#E8DDD0] bg-[#FFFDF8] sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl">暫存訂單</DialogTitle>
            <DialogDescription>先幫客人留著，忙完再回來結帳。</DialogDescription>
          </DialogHeader>
          <div className="max-h-[60vh] space-y-2 overflow-y-auto thin-scrollbar">
            {heldOrders.length ? heldOrders.map(order => (
              <div key={order.id} className="rounded-2xl border border-[#F5EFE6] p-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-[#5C4A3A]">{order.label} · {order.items.reduce((sum, line) => sum + line.quantity, 0)} 件</div>
                    <div className="mt-0.5 text-[10px] text-[#B0A090]">{formatTime(order.createdAt)} 暫存 · {formatMoney(order.items.reduce((sum, line) => sum + line.price * line.quantity - line.discountAmount, 0))}</div>
                  </div>
                  <div className="flex gap-1">
                    <Button size="sm" className="h-8 rounded-full bg-[#5FA0BE] px-3 text-[10px]" onClick={() => restoreOrder(order)}>取回</Button>
                    <button onClick={() => deleteHeld(order.id)} className="grid size-8 place-items-center rounded-full text-[#B0A090] hover:bg-[#F9E7E2] hover:text-[#B65749]"><Trash2 className="size-3.5" /></button>
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap gap-1">
                  {order.items.slice(0, 4).map(line => (
                    <span key={line.productId} className="rounded-full bg-[#F5EFE6] px-2 py-0.5 text-[9px] text-[#7A6A5A]">{line.name} ×{line.quantity}</span>
                  ))}
                  {order.items.length > 4 && <span className="text-[9px] text-[#B0A090]">另 {order.items.length - 4} 項</span>}
                </div>
              </div>
            )) : (
              <EmptyState compact icon={PauseCircle} title="目前沒有暫存訂單" description="在購物車上方按「暫存」，就能把這一筆先留著。" />
            )}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(lastSale)} onOpenChange={open => !open && setLastSale(null)}>
        <DialogContent className="max-h-[94vh] overflow-y-auto rounded-[26px] border-[#E8DDD0] bg-[#FFFDF8] p-0 sm:max-w-md thin-scrollbar">
          <div className="bg-[#5FA0BE] px-6 py-5 text-[#FFFDF8]">
            <div className="flex items-center gap-3">
              <div className="grid size-11 place-items-center rounded-full bg-[#F5C842] text-[#5C4A3A]"><Check className="size-5" /></div>
              <div>
                <div className="font-serif text-xl font-bold">結帳完成</div>
                <div className="mt-0.5 text-[11px] text-[#EAF4FA]">謝謝光臨，記得把收據給客人。</div>
              </div>
            </div>
            <div className="mt-5 flex items-end justify-between">
              <div>
                <div className="text-[10px] text-[#D8EBF5]">找零</div>
                <div className="font-display text-3xl font-extrabold tabular-nums">{formatMoney(lastSale?.changeDue)}</div>
              </div>
              <div className="text-right text-[10px] text-[#EAF4FA]">
                <div>{lastSale?.saleNo}</div>
                <div className="mt-1">{lastSale ? formatTime(lastSale.createdAt ?? new Date()) : ""}</div>
              </div>
            </div>
          </div>
          {lastSale && settings && (
            <div className="px-4 py-4">
              <Receipt sale={lastSale} store={settings} staffName={lastSale.staffName} />
            </div>
          )}
          <div className="sticky bottom-0 flex gap-2 border-t border-[#F5EFE6] bg-[#FFFDF8] p-4">
            <Button variant="outline" className="flex-1 rounded-full border-[#E8DDD0]" onClick={() => setLastSale(null)}>下一筆</Button>
            <Button className="flex-1 rounded-full bg-[#5FA0BE]" onClick={() => window.print()}>
              <ReceiptText className="size-4" />
              列印收據
            </Button>
          </div>
        </DialogContent>
      </Dialog>

    </div>
  );
}
