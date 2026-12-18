import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock3,
  Eye,
  PackageCheck,
  Phone,
  Plus,
  Search,
  Trash2,
  Truck,
  UserRound,
  XCircle,
} from "lucide-react";
import { EmptyState, MetricCard, PageHeader, SectionCard, StatusBadge } from "@/components/pos/Shared";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import type { PreorderRow, ProductRow } from "@/lib/api-types";
import { formatDate, formatDateTime, formatMoney } from "@/lib/pos-utils";
import { cn } from "@/lib/utils";
import { trpc } from "@/lib/trpc";

type PreorderStatusFilter = "all" | "ordered" | "arrived" | "picked_up" | "cancelled";
type DraftItem = { productId: number | null; quantity: number; unitPrice: number };

const statusTabs: { value: PreorderStatusFilter; label: string }[] = [
  { value: "all", label: "全部" },
  { value: "ordered", label: "待到貨" },
  { value: "arrived", label: "已到貨待取" },
  { value: "picked_up", label: "已取貨" },
  { value: "cancelled", label: "已取消" },
];
const preorderStatusLabels: Record<PreorderStatusFilter, string> = {
  all: "全部",
  ordered: "待到貨",
  arrived: "已到貨待取",
  picked_up: "已取貨",
  cancelled: "已取消",
};

function CreatePreorderDialog({
  open,
  onOpenChange,
  products,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  products: ProductRow[];
  onCreated: () => void;
}) {
  const utils = trpc.useUtils();
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [expectedDate, setExpectedDate] = useState("");
  const [deposit, setDeposit] = useState(0);
  const [notes, setNotes] = useState("");
  const [items, setItems] = useState<DraftItem[]>([{ productId: null, quantity: 1, unitPrice: 0 }]);

  useEffect(() => {
    if (!open) return;
    setCustomerName("");
    setCustomerPhone("");
    setExpectedDate("");
    setDeposit(0);
    setNotes("");
    setItems([{ productId: null, quantity: 1, unitPrice: 0 }]);
  }, [open]);

  const createMutation = trpc.pos.preorders.create.useMutation({
    onSuccess: result => {
      toast.success(`預購單 ${result.orderNo} 已建立`);
      onOpenChange(false);
      onCreated();
      void utils.pos.preorders.list.invalidate();
    },
    onError: error => toast.error(error.message),
  });

  function updateItem(index: number, patch: Partial<DraftItem>) {
    setItems(current => current.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item)));
  }

  function chooseProduct(index: number, value: string) {
    const productId = value ? Number(value) : null;
    const product = products.find(item => item.id === productId);
    updateItem(index, { productId, unitPrice: product?.price ?? 0 });
  }

  const total = items.reduce((sum, item) => sum + (item.productId ? item.quantity * item.unitPrice : 0), 0);
  const validItems = items.filter(item => item.productId !== null && Number.isInteger(item.quantity) && item.quantity > 0 && Number.isInteger(item.unitPrice) && item.unitPrice >= 0);

  function submit() {
    if (!customerName.trim()) return toast.error("請輸入客人姓名");
    if (customerPhone.trim().length < 6) return toast.error("請輸入有效聯絡電話");
    if (items.some(item => !item.productId)) return toast.error("請選擇每一項預購商品／規格");
    if (validItems.length !== items.length) return toast.error("數量須為正整數，價格不可為負數");
    if (deposit < 0 || !Number.isInteger(deposit)) return toast.error("訂金須為 0 或以上的整數");
    if (deposit > total) return toast.error("訂金不可大於預購單總額");
    createMutation.mutate({
      customerName,
      customerPhone,
      expectedDate: expectedDate || undefined,
      deposit,
      notes: notes || undefined,
      items: validItems.map(item => ({ productId: item.productId!, quantity: item.quantity, unitPrice: item.unitPrice })),
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto rounded-[26px] border-[#E8DDD0] bg-[#FFFDF8] p-0 sm:max-w-2xl thin-scrollbar">
        <DialogHeader className="border-b border-[#F5EFE6] px-6 pb-4 pt-6">
          <DialogTitle className="font-serif text-2xl">建立客人預購單</DialogTitle>
          <DialogDescription>先記下客人想要的商品與訂金，貨到後再通知取貨。</DialogDescription>
        </DialogHeader>
        <div className="space-y-5 px-6 py-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="preorder-customer-name">客人姓名 *</Label>
              <Input id="preorder-customer-name" value={customerName} onChange={event => setCustomerName(event.target.value)} className="mt-1.5" placeholder="請輸入姓名" />
            </div>
            <div>
              <Label htmlFor="preorder-customer-phone">聯絡電話 *</Label>
              <Input id="preorder-customer-phone" value={customerPhone} onChange={event => setCustomerPhone(event.target.value)} className="mt-1.5 font-display" placeholder="0912-345-678" />
            </div>
            <div>
              <Label htmlFor="preorder-expected-date">預計到貨日</Label>
              <Input id="preorder-expected-date" type="date" value={expectedDate} onChange={event => setExpectedDate(event.target.value)} className="mt-1.5" />
            </div>
            <div>
              <Label htmlFor="preorder-deposit">已收訂金（僅記錄）</Label>
              <Input id="preorder-deposit" type="number" min={0} step={1} value={deposit} onChange={event => setDeposit(Number(event.target.value) || 0)} className="mt-1.5 font-display tabular-nums" />
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-[#F5EFE6]">
            <div className="flex items-center justify-between border-b border-[#F5EFE6] px-4 py-3">
              <div>
                <div className="text-xs font-semibold text-[#5C4A3A]">預購商品</div>
                <div className="mt-0.5 text-[10px] text-[#A28F7D]">價格會保留建立當下的報價</div>
              </div>
              <Button size="sm" variant="outline" className="h-8 rounded-full text-[10px]" onClick={() => setItems(current => [...current, { productId: null, quantity: 1, unitPrice: 0 }])}>
                <Plus className="size-3.5" />加入品項
              </Button>
            </div>
            <div className="space-y-2 p-3">
              {items.map((item, index) => (
                <div key={index} className="grid grid-cols-[minmax(0,1fr)_72px_96px_32px] items-center gap-2">
                  <select value={item.productId ?? ""} onChange={event => chooseProduct(index, event.target.value)} className="h-10 min-w-0 rounded-lg border border-[#E8DDD0] bg-white px-2 text-[11px] text-[#5C4A3A]">
                    <option value="">選擇商品／規格</option>
                    {products.map(product => <option key={product.id} value={product.id}>{product.name}{product.variantName ? ` · ${product.variantName}` : ""} · {product.sku}</option>)}
                  </select>
                  <Input type="number" min={1} step={1} value={item.quantity} onChange={event => updateItem(index, { quantity: Number(event.target.value) || 0 })} className="h-10 text-center font-display text-xs" aria-label="預購數量" />
                  <Input type="number" min={0} step={1} value={item.unitPrice} onChange={event => updateItem(index, { unitPrice: Number(event.target.value) || 0 })} className="h-10 text-right font-display text-xs" aria-label="預購單價" />
                  <button type="button" aria-label="移除品項" onClick={() => setItems(current => current.length > 1 ? current.filter((_, itemIndex) => itemIndex !== index) : [{ productId: null, quantity: 1, unitPrice: 0 }])} className="grid size-8 place-items-center rounded-full text-[#B0A090] hover:bg-[#F9E7E2] hover:text-[#B65749]">
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              ))}
              <div className="grid grid-cols-[minmax(0,1fr)_72px_96px_32px] gap-2 px-1 text-[9px] text-[#A28F7D]">
                <span>商品與規格</span><span className="text-center">數量</span><span className="text-right">單價（元）</span><span />
              </div>
            </div>
            <div className="grid gap-2 border-t border-[#F5EFE6] bg-[#FBF8F2] px-4 py-3 sm:grid-cols-3 sm:items-center">
              <span className="text-[10px] text-[#8B7765]">{validItems.length} 項商品 · 訂金 {formatMoney(deposit)}</span>
              <span className="text-[11px] text-[#8B7765] sm:text-center">尚欠 {formatMoney(Math.max(0, total - deposit))}</span>
              <span className="font-display text-sm font-bold tabular-nums text-[#5FA0BE] sm:text-right">預購總額 {formatMoney(total)}</span>
            </div>
          </div>

          <div>
            <Label htmlFor="preorder-notes">備註</Label>
            <Textarea id="preorder-notes" value={notes} onChange={event => setNotes(event.target.value)} className="mt-1.5 min-h-20" placeholder="商品顏色、到貨通知方式或其他提醒…" />
          </div>
          <div className="rounded-xl border border-[#DCE8EC] bg-[#F0F7F9] px-3.5 py-3 text-[10px] leading-5 text-[#567486]">
            此欄只保存已收訂金的金額記錄，不代表系統執行收款；訂金不會計入 POS 銷售／班次，也不會在收銀台自動抵扣尾款。實際到貨請走採購入庫，取貨時請人工核對尾款並另行結帳。
          </div>
        </div>
        <div className="flex justify-end gap-2 border-t border-[#F5EFE6] px-6 py-4">
          <Button variant="outline" className="rounded-full" onClick={() => onOpenChange(false)}>取消</Button>
          <Button onClick={submit} disabled={createMutation.isPending} className="rounded-full bg-[#5FA0BE] px-6">{createMutation.isPending ? "建立中…" : "建立預購單"}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function PreorderDetail({ order, onClose }: { order: PreorderRow | null; onClose: () => void }) {
  const utils = trpc.useUtils();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const updateMutation = trpc.pos.preorders.updateStatus.useMutation({
    onSuccess: result => {
      const message = result.status === "arrived" ? "已標記到貨，可通知客人取貨" : result.status === "picked_up" ? "預購單已標記取貨" : "預購單已取消；訂金請另行處理";
      toast.success(message);
      setConfirmCancel(false);
      onClose();
      void utils.pos.preorders.list.invalidate();
      void utils.pos.preorders.get.invalidate({ id: order?.id ?? 0 });
    },
    onError: error => toast.error(error.message),
  });

  function setStatus(status: "arrived" | "picked_up" | "cancelled") {
    if (order) updateMutation.mutate({ id: order.id, status });
  }

  return (
    <>
      <Dialog open={Boolean(order)} onOpenChange={open => !open && onClose()}>
        <DialogContent className="max-h-[90vh] overflow-y-auto rounded-[26px] border-[#E8DDD0] bg-[#FFFDF8] p-0 sm:max-w-lg thin-scrollbar">
          {order && (
            <>
              <DialogHeader className="border-b border-[#F5EFE6] px-6 pb-4 pt-6">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <DialogTitle className="font-serif text-2xl">{order.orderNo}</DialogTitle>
                    <DialogDescription>{formatDate(order.createdAt)} 建立 · {order.items.length} 項商品</DialogDescription>
                  </div>
                  <StatusBadge status={order.status} label={preorderStatusLabels[order.status]} />
                </div>
              </DialogHeader>
              <div className="space-y-4 px-6 py-5">
                <div className="grid gap-3 rounded-2xl bg-[#FBF8F2] p-4 text-[11px] sm:grid-cols-2">
                  <div className="flex items-start gap-2"><UserRound className="mt-0.5 size-3.5 text-[#5FA0BE]" /><div><div className="text-[#B0A090]">客人</div><div className="mt-1 font-semibold text-[#5C4A3A]">{order.customerName}</div></div></div>
                  <div className="flex items-start gap-2"><Phone className="mt-0.5 size-3.5 text-[#5FA0BE]" /><div><div className="text-[#B0A090]">聯絡電話</div><div className="mt-1 font-display font-semibold text-[#5C4A3A]">{order.customerPhone}</div></div></div>
                  <div className="flex items-start gap-2"><CalendarDays className="mt-0.5 size-3.5 text-[#5FA0BE]" /><div><div className="text-[#B0A090]">預計到貨日</div><div className="mt-1 font-medium text-[#5C4A3A]">{order.expectedDate || "未指定"}</div></div></div>
                  <div className="flex items-start gap-2"><Clock3 className="mt-0.5 size-3.5 text-[#5FA0BE]" /><div><div className="text-[#B0A090]">最近狀態時間</div><div className="mt-1 font-medium text-[#5C4A3A]">{formatDateTime(order.status === "cancelled" ? order.cancelledAt : order.status === "picked_up" ? order.pickedUpAt : order.arrivedAt)}</div></div></div>
                </div>

                <div className="overflow-hidden rounded-2xl border border-[#F5EFE6]">
                  <div className="border-b border-[#F5EFE6] px-4 py-3 text-xs font-semibold text-[#5C4A3A]">商品明細</div>
                  <div className="divide-y divide-[#F3EDE3] px-4">
                    {order.items.map(item => (
                      <div key={item.id} className="flex items-center gap-3 py-3">
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[11px] font-medium text-[#5C4A3A]">{item.productName}{item.variantName ? ` · ${item.variantName}` : ""}</div>
                          <div className="mt-0.5 text-[9px] text-[#B0A090]">SKU {item.sku} · {formatMoney(item.unitPrice)} × {item.quantity}</div>
                        </div>
                        <div className="font-display text-xs font-semibold tabular-nums">{formatMoney(item.total)}</div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-2xl border border-[#F5EFE6] bg-white px-4 py-3 text-[10px]">
                  <div><div className="text-[#A28F7D]">預購總額</div><div className="mt-1 font-display text-sm font-bold tabular-nums text-[#5C4A3A]">{formatMoney(order.total)}</div></div>
                  <div><div className="text-[#A28F7D]">訂金記錄</div><div className="mt-1 font-display text-sm font-bold tabular-nums text-[#5FA0BE]">{formatMoney(order.deposit)}</div></div>
                  <div><div className="text-[#A28F7D]">尚欠金額</div><div className="mt-1 font-display text-sm font-bold tabular-nums text-[#A76D12]">{formatMoney(order.balanceDue)}</div></div>
                </div>

                {order.notes && <p className="rounded-xl bg-[#FBF8F2] px-3 py-2 text-[10px] leading-5 text-[#7A6A5A]">{order.notes}</p>}
                <p className="rounded-xl bg-[#F0F7F9] px-3 py-2 text-[10px] leading-5 text-[#567486]">狀態更新不會自動改動庫存或銷售。訂金不會帶入收銀台或自動抵扣尾款，取貨時請人工核對；取消時也需人工處理訂金。</p>

                <div className="flex flex-wrap justify-end gap-2">
                  {order.status === "ordered" && <Button onClick={() => setStatus("arrived")} disabled={updateMutation.isPending} className="rounded-full bg-[#5FA0BE]"><PackageCheck className="size-4" />標記已到貨</Button>}
                  {order.status === "arrived" && <Button onClick={() => setStatus("picked_up")} disabled={updateMutation.isPending} className="rounded-full bg-[#5FA0BE]"><CheckCircle2 className="size-4" />標記已取貨</Button>}
                  {(order.status === "ordered" || order.status === "arrived") && <Button variant="outline" className="rounded-full border-[#EBCFC8] text-[#B65749]" onClick={() => setConfirmCancel(true)} disabled={updateMutation.isPending}><XCircle className="size-4" />取消預購</Button>}
                  {(order.status === "picked_up" || order.status === "cancelled") && <Button variant="outline" className="rounded-full" onClick={onClose}>關閉</Button>}
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmCancel} onOpenChange={setConfirmCancel}>
        <AlertDialogContent className="rounded-[24px] border-[#E8DDD0] bg-[#FFFDF8]">
          <AlertDialogHeader>
            <AlertDialogTitle>確定取消這張預購單？</AlertDialogTitle>
            <AlertDialogDescription>取消後會保留單據紀錄，但系統不會自動退還或沒收 {formatMoney(order?.deposit ?? 0)} 訂金，也不會變更庫存或銷售資料，請另行處理訂金。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-full">先保留</AlertDialogCancel>
            <AlertDialogAction className="rounded-full bg-[#B65749]" disabled={updateMutation.isPending} onClick={() => setStatus("cancelled")}>{updateMutation.isPending ? "處理中…" : "確認取消"}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export default function Preorders() {
  const [status, setStatus] = useState<PreorderStatusFilter>("all");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(0);
  const [createOpen, setCreateOpen] = useState(false);
  const [detail, setDetail] = useState<PreorderRow | null>(null);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(0);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);
  const { data: orders, isLoading, isFetching } = trpc.pos.preorders.list.useQuery({ status, search: debouncedSearch, page });
  const { data: products } = trpc.pos.products.list.useQuery({ status: "active" });

  const stats = useMemo(() => {
    const rows = orders?.rows ?? [];
    const open = rows.filter(row => row.status === "ordered" || row.status === "arrived");
    return {
      pendingArrival: rows.filter(row => row.status === "ordered").length,
      readyPickup: rows.filter(row => row.status === "arrived").length,
      openBalance: open.reduce((sum, row) => sum + row.balanceDue, 0),
    };
  }, [orders]);

  return (
    <div className="space-y-5 animate-rise">
      <PageHeader
        eyebrow="CUSTOMER PREORDERS"
        title="客人預購單"
        description="替客人留下預購品項、訂金與到貨進度；採購入庫與實際收款仍分別走原有流程。"
        actions={<Button className="rounded-full bg-[#5FA0BE]" onClick={() => setCreateOpen(true)}><Plus className="size-4" />建立預購單</Button>}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <MetricCard label="待到貨" value={`${stats.pendingArrival} 張`} hint="等待商品實際到店" icon={Truck} tone="gold" />
        <MetricCard label="已到貨待取" value={`${stats.readyPickup} 張`} hint="可聯絡客人安排取貨" icon={PackageCheck} tone="blue" />
        <MetricCard label="未完成尚欠" value={formatMoney(stats.openBalance)} hint="目前篩選中未完成預購單" icon={Clock3} tone="rose" />
      </div>

      <SectionCard>
        <div className="flex flex-col gap-3 border-b border-[#F5EFE6] p-4 sm:p-5 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#B0A090]" />
            <Input value={search} onChange={event => setSearch(event.target.value)} placeholder="搜尋單號、客人姓名／電話或商品…" className="h-10 rounded-xl bg-[#FBF8F2] pl-10" />
          </div>
          <div className="flex gap-1 overflow-x-auto rounded-full bg-[#F5EFE6] p-1 no-scrollbar">
            {statusTabs.map(tab => (
              <button key={tab.value} onClick={() => { setStatus(tab.value); setPage(0); }} className={cn("shrink-0 rounded-full px-3 py-1.5 text-[10px] font-semibold", status === tab.value ? "bg-[#FFFDF8] text-[#5FA0BE] shadow-sm" : "text-[#8B7765]")}>{tab.label}</button>
            ))}
          </div>
        </div>

        {isLoading ? (
          <div className="space-y-3 p-5">{Array.from({ length: 5 }).map((_, index) => <Skeleton key={index} className="h-20 rounded-xl" />)}</div>
        ) : orders?.rows.length ? (
          <div className="divide-y divide-[#F3EDE3]">
            {orders.rows.map(order => (
              <div key={order.id} className="flex flex-col gap-3 px-4 py-4 transition-colors hover:bg-[#FBF8F2]/60 sm:flex-row sm:items-center sm:px-6">
                <div className="flex items-center gap-3 sm:w-[230px]">
                  <div className={cn("grid size-10 shrink-0 place-items-center rounded-xl", order.status === "picked_up" ? "bg-[#EAF4FA] text-[#2C6044]" : order.status === "cancelled" ? "bg-[#F9E7E2] text-[#B65749]" : order.status === "arrived" ? "bg-[#E7EEF2] text-[#4C748A]" : "bg-[#FBF1DD] text-[#986A1E]")}>
                    <ClipboardList className="size-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-display text-xs font-semibold text-[#5C4A3A]">{order.orderNo}</div>
                    <div className="mt-0.5 text-[10px] text-[#B0A090]">{formatDate(order.createdAt)}</div>
                  </div>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-semibold text-[#5C4A3A]">{order.customerName} <span className="font-normal text-[#A28F7D]">· {order.customerPhone}</span></div>
                  <div className="mt-0.5 text-[10px] text-[#B0A090]">{order.items.length} 項商品 · 預計 {order.expectedDate || "未指定"} 到貨 · 尚欠 {formatMoney(order.balanceDue)}</div>
                </div>
                <div className="flex items-center gap-3 sm:w-[190px] sm:justify-end">
                  <div className="text-right">
                    <div className="font-display text-sm font-bold tabular-nums text-[#5C4A3A]">{formatMoney(order.total)}</div>
                    <StatusBadge status={order.status} label={preorderStatusLabels[order.status]} className="mt-1" />
                  </div>
                  <Button variant="outline" size="sm" className="h-8 rounded-full border-[#E8DDD0] text-[10px]" onClick={() => setDetail(order)}><Eye className="size-3.5" />查看</Button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState icon={ClipboardList} title={search.trim() || status !== "all" ? "找不到符合條件的預購單" : "還沒有客人預購單"} description={search.trim() || status !== "all" ? "請試試其他搜尋條件，或改選「全部」狀態。" : "客人想預購時，建立一張單據就能追蹤到貨與取貨進度。"} action={!search.trim() && status === "all" ? <Button className="rounded-full bg-[#5FA0BE]" onClick={() => setCreateOpen(true)}><Plus className="size-4" />建立預購單</Button> : undefined} />
        )}
        {orders && orders.total > 0 && (
          <div className="flex flex-col gap-3 border-t border-[#F5EFE6] px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <span className="text-[10px] text-[#8B7765]">第 {page + 1} 頁 · 顯示第 {page * orders.pageSize + 1}–{page * orders.pageSize + orders.rows.length} 筆，共 {orders.total} 張</span>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" className="h-8 rounded-full text-[10px]" disabled={page === 0 || isFetching} onClick={() => setPage(current => Math.max(0, current - 1))}>上一頁</Button>
              <Button variant="outline" size="sm" className="h-8 rounded-full text-[10px]" disabled={!orders.hasMore || isFetching} onClick={() => setPage(current => current + 1)}>下一頁</Button>
            </div>
          </div>
        )}
      </SectionCard>

      <CreatePreorderDialog open={createOpen} onOpenChange={setCreateOpen} products={products ?? []} onCreated={() => setPage(0)} />
      <PreorderDetail order={detail} onClose={() => setDetail(null)} />
    </div>
  );
}
