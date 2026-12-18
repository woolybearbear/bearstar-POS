import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, Banknote, CheckCircle2, Clock3, Coins, LockKeyhole, PlayCircle, ReceiptText, WalletCards } from "lucide-react";
import { EmptyState, MetricCard, PageHeader, SectionCard, StatusBadge } from "@/components/pos/Shared";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { trpc } from "@/lib/trpc";
import { formatDate, formatDateTime, formatMoney, formatNumber, formatTime } from "@/lib/pos-utils";
import { cn } from "@/lib/utils";

function OpenShiftDialog({ open, onOpenChange, staff }: { open: boolean; onOpenChange: (open: boolean) => void; staff: { id: number; name: string }[] }) {
  const utils = trpc.useUtils();
  const [staffId, setStaffId] = useState<number | null>(staff[0]?.id ?? null);
  const [openingFloat, setOpeningFloat] = useState(2000);
  const [note, setNote] = useState("");

  useEffect(() => {
    if (!open) return;
    setStaffId(staff[0]?.id ?? null);
    setOpeningFloat(2000);
    setNote("");
  }, [open, staff]);

  const mutation = trpc.pos.shifts.open.useMutation({
    onSuccess: () => {
      toast.success("已開班，開始今天的營業吧");
      onOpenChange(false);
      void utils.pos.shifts.current.invalidate();
      void utils.pos.shifts.list.invalidate();
      void utils.pos.dashboard.get.invalidate();
    },
    onError: error => toast.error(error.message),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-[26px] border-[#E8DDD0] bg-[#FFFDF8] sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl">開始今天的班次</DialogTitle>
          <DialogDescription>先點一下抽屜裡的零用金，讓今天的現金有起點。</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <Label>開班店員</Label>
            <select value={staffId ?? ""} onChange={event => setStaffId(event.target.value ? Number(event.target.value) : null)} className="mt-1.5 flex h-10 w-full rounded-md border border-input bg-white px-3 text-sm">
              <option value="">未指定</option>
              {staff.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}
            </select>
          </div>
          <div>
            <Label>開班零用金（NT$）</Label>
            <Input type="number" min={0} value={openingFloat || ""} onChange={event => setOpeningFloat(Number(event.target.value) || 0)} className="mt-1.5 font-display text-xl" />
            <div className="mt-2 flex gap-2">
              {[1000, 2000, 3000, 5000].map(value => <button key={value} onClick={() => setOpeningFloat(value)} className="rounded-full border border-[#E8DDD0] px-3 py-1 font-display text-[10px] font-semibold text-[#7A6A5A] hover:border-[#5FA0BE]">{value}</button>)}
            </div>
          </div>
          <div>
            <Label>備註</Label>
            <Textarea value={note} onChange={event => setNote(event.target.value)} className="mt-1.5 min-h-16" placeholder="例：早班、交接事項…" />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" className="rounded-full" onClick={() => onOpenChange(false)}>取消</Button>
            <Button onClick={() => mutation.mutate({ openingFloat, note: note || undefined })} disabled={mutation.isPending} className="rounded-full bg-[#5FA0BE] px-6">{mutation.isPending ? "開班中…" : "確認開班"}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function CloseShiftDialog({ open, onOpenChange, shift }: { open: boolean; onOpenChange: (open: boolean) => void; shift: { id: number; expectedCash: number; openingFloat: number } | null }) {
  const utils = trpc.useUtils();
  const [actualCash, setActualCash] = useState(0);
  const [note, setNote] = useState("");

  useEffect(() => {
    if (open && shift) {
      setActualCash(shift.expectedCash);
      setNote("");
    }
  }, [open, shift]);

  const mutation = trpc.pos.shifts.close.useMutation({
    onSuccess: result => {
      toast.success(result.difference === 0 ? "關班完成，現金剛剛好" : `關班完成，現金差異 ${formatMoney(result.difference)}`);
      onOpenChange(false);
      void utils.pos.shifts.current.invalidate();
      void utils.pos.shifts.list.invalidate();
      void utils.pos.dashboard.get.invalidate();
    },
    onError: error => toast.error(error.message),
  });

  const difference = shift ? actualCash - shift.expectedCash : 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-[26px] border-[#E8DDD0] bg-[#FFFDF8] sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl">關班與現金對帳</DialogTitle>
          <DialogDescription>點一下抽屜裡的現金，和系統預估對照。</DialogDescription>
        </DialogHeader>
        {shift && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-2xl bg-[#FBF8F2] p-4 text-[11px]">
              <div><div className="text-[#B0A090]">開班零用金</div><div className="mt-1 font-display text-lg font-semibold tabular-nums">{formatMoney(shift.openingFloat)}</div></div>
              <div><div className="text-[#B0A090]">系統預估現金</div><div className="mt-1 font-display text-lg font-bold tabular-nums text-[#5FA0BE]">{formatMoney(shift.expectedCash)}</div></div>
            </div>
            <div>
              <Label>實際點鈔金額（NT$）</Label>
              <Input type="number" min={0} value={actualCash || ""} onChange={event => setActualCash(Number(event.target.value) || 0)} className="mt-1.5 font-display text-xl" />
            </div>
            <div className={cn("flex items-center justify-between rounded-2xl px-4 py-3", difference === 0 ? "bg-[#EAF4FA] text-[#2C6044]" : "bg-[#F9E7E2] text-[#B65749]")}>
              <span className="text-[11px] font-medium">{difference === 0 ? "現金相符" : difference > 0 ? "現金多出" : "現金短少"}</span>
              <span className="font-display text-xl font-bold tabular-nums">{difference > 0 ? "+" : ""}{formatMoney(difference)}</span>
            </div>
            <div>
              <Label>關班備註</Label>
              <Textarea value={note} onChange={event => setNote(event.target.value)} className="mt-1.5 min-h-16" placeholder="例：交接給晚班、抽屜有零錢不足…" />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" className="rounded-full" onClick={() => onOpenChange(false)}>先不關</Button>
              <Button onClick={() => mutation.mutate({ shiftId: shift.id, actualCash, note: note || undefined })} disabled={mutation.isPending} className="rounded-full bg-[#B65749] px-6 hover:bg-[#A34C40]">{mutation.isPending ? "關班中…" : "確認關班"}</Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function Shifts() {
  const [openDialog, setOpenDialog] = useState(false);
  const [closeDialog, setCloseDialog] = useState(false);
  const { data: current, isLoading } = trpc.pos.shifts.current.useQuery();
  const { data: history, isLoading: historyLoading } = trpc.pos.shifts.list.useQuery({ limit: 50 });
  const { data: staff } = trpc.pos.staff.list.useQuery({});

  const stats = useMemo(() => {
    const closed = (history ?? []).filter(shift => shift.status === "closed");
    const differences = closed.reduce((sum, shift) => sum + Math.abs(shift.difference ?? 0), 0);
    return {
      total: history?.length ?? 0,
      sales: closed.reduce((sum, shift) => sum + shift.totalSales, 0),
      difference: differences,
      balanced: closed.filter(shift => (shift.difference ?? 0) === 0).length,
    };
  }, [history]);

  return (
    <div className="space-y-5 animate-rise">
      <PageHeader
        eyebrow="CASH DRAWER"
        title="把今天的現金，好好收好"
        description="開班有起點，關班有交代。每一筆現金銷售與退款，都讓對帳更清楚。"
        actions={
          !current ? (
            <Button className="rounded-full bg-[#5FA0BE]" onClick={() => setOpenDialog(true)}><PlayCircle className="size-4" />開始新班次</Button>
          ) : (
            <Button variant="outline" className="rounded-full border-[#EBCFC8] text-[#B65749]" onClick={() => setCloseDialog(true)}><LockKeyhole className="size-4" />關班對帳</Button>
          )
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="班次紀錄" value={`${formatNumber(stats.total)} 班`} hint="最近 50 班" icon={Clock3} tone="green" />
        <MetricCard label="歷史營業額" value={formatMoney(stats.sales)} hint="已關班合計" icon={ReceiptText} tone="gold" />
        <MetricCard label="現金差異" value={formatMoney(stats.difference)} hint="絕對值合計" icon={AlertTriangle} tone={stats.difference > 0 ? "rose" : "green"} />
        <MetricCard label="完美對帳" value={`${stats.balanced} 班`} hint="差異為 0 的班次" icon={CheckCircle2} tone="blue" />
      </div>

      {isLoading ? (
        <Skeleton className="h-[300px] rounded-[22px]" />
      ) : current ? (
        <div className="grid gap-4 xl:grid-cols-[1.2fr_0.8fr]">
          <div className="relative overflow-hidden rounded-[26px] bg-[#5FA0BE] p-6 text-[#FFFDF8] sm:p-8">
            <div className="pointer-events-none absolute -right-20 -top-20 size-64 rounded-full bg-[#F5C842]/10 blur-2xl" />
            <div className="relative">
              <div className="flex items-center gap-2 text-[11px] text-[#EAF4FA]"><span className="size-2 animate-soft-pulse rounded-full bg-[#8ED39B]" />進行中的班次</div>
              <h2 className="mt-3 font-serif text-3xl font-bold">{current.staffName}，今天辛苦了</h2>
              <p className="mt-2 text-[12px] text-[#EAF4FA]">從 {formatTime(current.openedAt)} 開始，已經完成 {current.ordersCount} 筆交易。</p>

              <div className="mt-7 grid grid-cols-2 gap-5 sm:grid-cols-4">
                <div><div className="text-[10px] text-[#D8EBF5]">營業額</div><div className="mt-1 font-display text-2xl font-bold tabular-nums">{formatMoney(current.totalSales)}</div></div>
                <div><div className="text-[10px] text-[#D8EBF5]">現金銷售</div><div className="mt-1 font-display text-2xl font-bold tabular-nums">{formatMoney(current.cashSales)}</div></div>
                <div><div className="text-[10px] text-[#D8EBF5]">開班零用金</div><div className="mt-1 font-display text-2xl font-bold tabular-nums">{formatMoney(current.openingFloat)}</div></div>
                <div><div className="text-[10px] text-[#D8EBF5]">預估現金</div><div className="mt-1 font-display text-2xl font-bold tabular-nums text-[#F5C842]">{formatMoney(current.expectedCash)}</div></div>
              </div>

              <div className="mt-7 flex flex-wrap gap-2">
                <Button onClick={() => setCloseDialog(true)} className="rounded-full bg-[#F5C842] text-[#5C4A3A] hover:bg-[#EAB247]"><LockKeyhole className="size-4" />關班對帳</Button>
                <div className="rounded-full border border-white/15 px-3 py-2 text-[10px] text-[#EAF4FA]">退款合計 {formatMoney(current.refundsTotal)}</div>
              </div>
            </div>
          </div>

          <SectionCard title="現金小抄" description="關班前，先確認這幾件事。">
            <div className="space-y-3 px-5 pb-5 pt-4 sm:px-6">
              {[
                { label: "開班零用金", value: current.openingFloat, icon: Coins },
                { label: "現金銷售", value: current.cashSales, icon: Banknote },
                { label: "現金退款", value: -current.cashRefunds, icon: ReceiptText },
                { label: "預估抽屜現金", value: current.expectedCash, icon: WalletCards },
              ].map((item, index) => (
                <div key={item.label} className={cn("flex items-center gap-3 rounded-xl px-3 py-2.5", index === 3 ? "bg-[#EAF4FA]" : "bg-[#FBF8F2]")}>
                  <item.icon className={cn("size-4", index === 3 ? "text-[#5FA0BE]" : "text-[#8B7765]")} />
                  <span className="flex-1 text-[11px] text-[#7A6A5A]">{item.label}</span>
                  <span className="font-display text-xs font-semibold tabular-nums text-[#5C4A3A]">{formatMoney(item.value)}</span>
                </div>
              ))}
              <p className="text-[10px] leading-5 text-[#B0A090]">現金退款會從本班現金中扣除；信用卡與 LINE Pay 退款不影響抽屜現金。</p>
            </div>
          </SectionCard>
        </div>
      ) : (
        <SectionCard>
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <div className="grid size-14 place-items-center rounded-2xl bg-[#FBF1DD] text-[#986A1E]"><WalletCards className="size-6" /></div>
            <h2 className="mt-4 font-serif text-2xl font-bold text-[#5C4A3A]">抽屜正在等你打開</h2>
            <p className="mt-2 max-w-md text-xs leading-6 text-[#8B7765]">開班後才能開始收銀。輸入抽屜裡的零用金，系統就會開始記錄今天的現金流。</p>
            <Button className="mt-5 rounded-full bg-[#5FA0BE] px-6" onClick={() => setOpenDialog(true)}><PlayCircle className="size-4" />開始新班次</Button>
          </div>
        </SectionCard>
      )}

      <SectionCard title="班次歷史" description="每一班的開始、結束與現金差異。">
        {historyLoading ? (
          <div className="space-y-3 p-5">{Array.from({ length: 5 }).map((_, index) => <Skeleton key={index} className="h-16 rounded-xl" />)}</div>
        ) : history?.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-[#F5EFE6] text-left text-[10px] uppercase tracking-wide text-[#B0A090]">
                  <th className="px-5 py-3 font-medium">班次</th>
                  <th className="px-3 py-3 font-medium">店員</th>
                  <th className="px-3 py-3 text-right font-medium">營業額</th>
                  <th className="px-3 py-3 text-right font-medium">現金銷售</th>
                  <th className="px-3 py-3 text-right font-medium">預估／實點</th>
                  <th className="px-3 py-3 text-right font-medium">差異</th>
                  <th className="px-5 py-3 text-right font-medium">狀態</th>
                </tr>
              </thead>
              <tbody>
                {history.map(shift => (
                  <tr key={shift.id} className="border-b border-[#F3EDE3] hover:bg-[#FBF8F2]/60">
                    <td className="px-5 py-3"><div className="text-[11px] font-medium text-[#5C4A3A]">{formatDate(shift.openedAt)}</div><div className="mt-0.5 text-[9px] text-[#B0A090]">{formatTime(shift.openedAt)} – {shift.closedAt ? formatTime(shift.closedAt) : "進行中"}</div></td>
                    <td className="px-3 py-3 text-[11px] text-[#7A6A5A]">{shift.staffName}</td>
                    <td className="px-3 py-3 text-right font-display text-[11px] font-semibold tabular-nums">{formatMoney(shift.totalSales)}</td>
                    <td className="px-3 py-3 text-right font-display text-[11px] tabular-nums text-[#7A6A5A]">{formatMoney(shift.cashSales)}</td>
                    <td className="px-3 py-3 text-right font-display text-[11px] tabular-nums text-[#7A6A5A]">{formatMoney(shift.expectedCash)} / {formatMoney(shift.actualCash)}</td>
                    <td className={cn("px-3 py-3 text-right font-display text-[11px] font-semibold tabular-nums", (shift.difference ?? 0) === 0 ? "text-[#2C6044]" : "text-[#B65749]")}>{(shift.difference ?? 0) > 0 ? "+" : ""}{formatMoney(shift.difference)}</td>
                    <td className="px-5 py-3 text-right"><StatusBadge status={shift.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon={Clock3} title="還沒有班次紀錄" description="第一次開班後，這裡會留下每一天的現金軌跡。" />
        )}
      </SectionCard>

      <OpenShiftDialog open={openDialog} onOpenChange={setOpenDialog} staff={staff ?? []} />
      <CloseShiftDialog open={closeDialog} onOpenChange={setCloseDialog} shift={current ? { id: current.id, expectedCash: current.expectedCash, openingFloat: current.openingFloat } : null} />
    </div>
  );
}
