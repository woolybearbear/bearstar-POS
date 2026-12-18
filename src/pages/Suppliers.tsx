import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ClipboardList, Mail, MapPin, PackageCheck, Pencil, Phone, Plus, Search, Truck } from "lucide-react";
import { EmptyState, MetricCard, PageHeader, SectionCard } from "@/components/pos/Shared";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { trpc } from "@/lib/trpc";
import type { SupplierRow } from "@/lib/api-types";
import { formatMoney, formatNumber } from "@/lib/pos-utils";
import { cn } from "@/lib/utils";
import { Link } from "wouter";

type SupplierDraft = {
  name: string;
  contactName: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
  active: boolean;
};

const emptyDraft: SupplierDraft = { name: "", contactName: "", phone: "", email: "", address: "", notes: "", active: true };

function SupplierDialog({ open, onOpenChange, supplier }: { open: boolean; onOpenChange: (open: boolean) => void; supplier: SupplierRow | null }) {
  const utils = trpc.useUtils();
  const [draft, setDraft] = useState<SupplierDraft>(emptyDraft);

  useEffect(() => {
    if (!open) return;
    setDraft(
      supplier
        ? {
            name: supplier.name,
            contactName: supplier.contactName ?? "",
            phone: supplier.phone ?? "",
            email: supplier.email ?? "",
            address: supplier.address ?? "",
            notes: supplier.notes ?? "",
            active: supplier.active,
          }
        : emptyDraft
    );
  }, [open, supplier]);

  const createMutation = trpc.pos.suppliers.create.useMutation({
    onSuccess: () => {
      toast.success("供應商已建立");
      onOpenChange(false);
      void utils.pos.suppliers.list.invalidate();
    },
    onError: error => toast.error(error.message),
  });
  const updateMutation = trpc.pos.suppliers.update.useMutation({
    onSuccess: () => {
      toast.success("供應商資料已更新");
      onOpenChange(false);
      void utils.pos.suppliers.list.invalidate();
    },
    onError: error => toast.error(error.message),
  });

  function submit() {
    if (!draft.name.trim()) return toast.error("請輸入供應商名稱");
    if (supplier) updateMutation.mutate({ id: supplier.id, ...draft });
    else createMutation.mutate(draft);
  }

  const pending = createMutation.isPending || updateMutation.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-[26px] border-[#E8DDD0] bg-[#FFFDF8] sm:max-w-lg thin-scrollbar">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl">{supplier ? "編輯供應商" : "新增供應商"}</DialogTitle>
          <DialogDescription>留下聯絡人與配送資訊，補貨時會更順利。</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <Label>供應商名稱 *</Label>
            <Input value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} className="mt-1.5" placeholder="毛球小農糧食社" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>聯絡人</Label>
              <Input value={draft.contactName} onChange={event => setDraft({ ...draft, contactName: event.target.value })} className="mt-1.5" placeholder="李美惠" />
            </div>
            <div>
              <Label>電話</Label>
              <Input value={draft.phone} onChange={event => setDraft({ ...draft, phone: event.target.value })} className="mt-1.5" placeholder="02-2568-1234" />
            </div>
            <div className="sm:col-span-2">
              <Label>Email</Label>
              <Input type="email" value={draft.email} onChange={event => setDraft({ ...draft, email: event.target.value })} className="mt-1.5" placeholder="service@example.tw" />
            </div>
            <div className="sm:col-span-2">
              <Label>地址</Label>
              <Input value={draft.address} onChange={event => setDraft({ ...draft, address: event.target.value })} className="mt-1.5" placeholder="新北市…" />
            </div>
            <div className="sm:col-span-2">
              <Label>備註</Label>
              <Textarea value={draft.notes} onChange={event => setDraft({ ...draft, notes: event.target.value })} className="mt-1.5 min-h-20" placeholder="配送日、最低訂購量、聯絡偏好…" />
            </div>
          </div>
          {supplier && (
            <label className="flex items-center gap-2 text-sm text-[#7A6A5A]">
              <input type="checkbox" checked={draft.active} onChange={event => setDraft({ ...draft, active: event.target.checked })} className="size-4 accent-[#5FA0BE]" />
              啟用這位供應商
            </label>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="outline" className="rounded-full" onClick={() => onOpenChange(false)}>取消</Button>
            <Button onClick={submit} disabled={pending} className="rounded-full bg-[#5FA0BE] px-6">{pending ? "儲存中…" : supplier ? "儲存變更" : "建立供應商"}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function Suppliers() {
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<SupplierRow | null>(null);
  const { data: suppliers, isLoading } = trpc.pos.suppliers.list.useQuery({ search });

  const stats = useMemo(() => {
    const rows = suppliers ?? [];
    return {
      count: rows.length,
      active: rows.filter(row => row.active).length,
      pending: rows.reduce((sum, row) => sum + row.openPurchaseCount, 0),
      pendingTotal: rows.reduce((sum, row) => sum + row.openPurchaseTotal, 0),
    };
  }, [suppliers]);

  return (
    <div className="space-y-5 animate-rise">
      <PageHeader
        eyebrow="SUPPLY PARTNERS"
        title="一起把好物帶進店裡"
        description="從糧食、墊材到籠具，謝謝這些夥伴讓熊星研所的貨架一直有故事。"
        actions={
          <>
            <Link href="/purchases">
              <Button variant="outline" className="rounded-full border-[#E8DDD0] bg-[#FFFDF8]"><ClipboardList className="size-4" />採購單</Button>
            </Link>
            <Button className="rounded-full bg-[#5FA0BE]" onClick={() => { setEditing(null); setOpen(true); }}><Plus className="size-4" />新增供應商</Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="供應商" value={`${formatNumber(stats.count)} 家`} hint={`${stats.active} 家啟用中`} icon={Truck} tone="green" />
        <MetricCard label="待收採購單" value={`${stats.pending} 張`} hint="尚未完成收貨" icon={PackageCheck} tone="gold" />
        <MetricCard label="待收貨金額" value={formatMoney(stats.pendingTotal)} hint="以採購成本計算" icon={ClipboardList} tone="blue" />
        <MetricCard label="合作中" value={`${stats.active} 家`} hint="可繼續建立採購單" icon={Truck} tone="rose" />
      </div>

      <SectionCard>
        <div className="border-b border-[#F5EFE6] p-4 sm:p-5">
          <div className="relative max-w-md">
            <Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#B0A090]" />
            <Input value={search} onChange={event => setSearch(event.target.value)} placeholder="搜尋供應商、聯絡人或電話…" className="h-10 rounded-xl bg-[#FBF8F2] pl-10" />
          </div>
        </div>

        {isLoading ? (
          <div className="grid gap-3 p-5 sm:grid-cols-2">{Array.from({ length: 4 }).map((_, index) => <Skeleton key={index} className="h-52 rounded-2xl" />)}</div>
        ) : suppliers?.length ? (
          <div className="grid gap-3 p-4 sm:grid-cols-2 sm:p-5">
            {suppliers.map(supplier => (
              <div key={supplier.id} className={cn("rounded-[20px] border border-[#F5EFE6] bg-[#FFFDF8] p-5 transition-all hover:border-[#E8DDD0] hover:shadow-[0_16px_30px_-28px_rgba(33,78,59,0.4)]", !supplier.active && "opacity-60")}>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="grid size-11 place-items-center rounded-2xl bg-[#EAF4FA] text-[#5FA0BE]"><Truck className="size-5" strokeWidth={1.7} /></div>
                    <div>
                      <div className="text-sm font-bold text-[#5C4A3A]">{supplier.name}</div>
                      <div className="mt-0.5 text-[10px] text-[#B0A090]">{supplier.contactName || "未指定聯絡人"}{!supplier.active ? " · 已停用" : ""}</div>
                    </div>
                  </div>
                  <button onClick={() => { setEditing(supplier); setOpen(true); }} className="grid size-8 place-items-center rounded-full text-[#8B7765] hover:bg-[#F5EFE6] hover:text-[#5FA0BE]" aria-label="編輯供應商"><Pencil className="size-3.5" /></button>
                </div>

                <div className="mt-4 space-y-2 text-[11px]">
                  {supplier.phone && <div className="flex items-center gap-2 text-[#5E554A]"><Phone className="size-3.5 text-[#B0A090]" />{supplier.phone}</div>}
                  {supplier.email && <div className="flex items-center gap-2 text-[#5E554A]"><Mail className="size-3.5 text-[#B0A090]" />{supplier.email}</div>}
                  {supplier.address && <div className="flex items-start gap-2 text-[#5E554A]"><MapPin className="mt-0.5 size-3.5 shrink-0 text-[#B0A090]" /><span className="line-clamp-2">{supplier.address}</span></div>}
                </div>

                {supplier.notes && <p className="mt-3 line-clamp-2 rounded-xl bg-[#FBF8F2] px-3 py-2 text-[10px] leading-5 text-[#8B7765]">{supplier.notes}</p>}

                <div className="mt-4 flex items-center justify-between border-t border-[#F5EFE6] pt-3">
                  <div>
                    <div className="text-[9px] text-[#B0A090]">待收採購</div>
                    <div className="mt-0.5 font-display text-xs font-semibold tabular-nums text-[#5C4A3A]">{supplier.openPurchaseCount} 張 · {formatMoney(supplier.openPurchaseTotal)}</div>
                  </div>
                  <Link href="/purchases" className="text-[10px] font-semibold text-[#5FA0BE] hover:underline">查看採購 →</Link>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState icon={Truck} title="還沒有供應商" description="新增合作夥伴，下一次補貨就有清楚的聯絡資訊。" action={<Button className="rounded-full bg-[#5FA0BE]" onClick={() => { setEditing(null); setOpen(true); }}><Plus className="size-4" />新增供應商</Button>} />
        )}
      </SectionCard>

      <SupplierDialog open={open} onOpenChange={setOpen} supplier={editing} />
    </div>
  );
}
