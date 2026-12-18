import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CalendarDays, CircleDollarSign, Pencil, Plus, ReceiptText, Trash2 } from "lucide-react";
import { EmptyState, MetricCard, PageHeader, SectionCard } from "@/components/pos/Shared";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import type { RouterOutputs } from "@/lib/api-types";
import { MAX_EXPENSE_AMOUNT, validateExpenseForm } from "@/lib/expense-form";
import { formatDate, formatMoney, monthStartInput, taipeiDateInput } from "@/lib/pos-utils";
import { expenseCategories, expenseCategoryLabels, type ExpenseCategory } from "@shared/expense-categories";

type ExpenseRow = RouterOutputs["pos"]["expenses"]["list"]["rows"][number];
type ExpenseDraft = {
  expenseDate: string;
  category: ExpenseCategory;
  title: string;
  amount: string;
  note: string;
};

const createDraft = (defaultDate: string): ExpenseDraft => ({
  expenseDate: defaultDate,
  category: "other",
  title: "",
  amount: "",
  note: "",
});

function ExpenseDialog({
  open,
  onOpenChange,
  expense,
  defaultDate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  expense: ExpenseRow | null;
  defaultDate: string;
}) {
  const utils = trpc.useUtils();
  const [draft, setDraft] = useState<ExpenseDraft>(() => createDraft(defaultDate));

  useEffect(() => {
    if (!open) return;
    setDraft(expense
      ? {
          expenseDate: expense.expenseDate,
          category: expense.category,
          title: expense.title,
          amount: String(expense.amount),
          note: expense.note ?? "",
        }
      : createDraft(defaultDate));
  }, [open, expense, defaultDate]);

  const createMutation = trpc.pos.expenses.create.useMutation({
    onSuccess: () => {
      toast.success("支出已記下來");
      onOpenChange(false);
      void utils.pos.expenses.list.invalidate();
    },
    onError: error => toast.error(error.message),
  });
  const updateMutation = trpc.pos.expenses.update.useMutation({
    onSuccess: () => {
      toast.success("支出紀錄已更新");
      onOpenChange(false);
      void utils.pos.expenses.list.invalidate();
    },
    onError: error => toast.error(error.message),
  });

  function submit() {
    const validationError = validateExpenseForm(draft);
    if (validationError) return toast.error(validationError);
    const amount = Number(draft.amount);
    const values = {
      expenseDate: draft.expenseDate,
      category: draft.category,
      title: draft.title.trim(),
      amount,
      note: draft.note.trim() || undefined,
    };
    if (expense) updateMutation.mutate({ id: expense.id, ...values });
    else createMutation.mutate(values);
  }

  const pending = createMutation.isPending || updateMutation.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-[26px] border-[#E8DDD0] bg-[#FFFDF8] sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl">{expense ? "編輯支出" : "記下一筆支出"}</DialogTitle>
          <DialogDescription>只統計在這裡手動登記的支出；採購單不會自動併入。</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={event => { event.preventDefault(); submit(); }}>
        <div className="space-y-4 py-2">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="expense-date">支出日期 *</Label>
              <Input id="expense-date" type="date" required value={draft.expenseDate} onChange={event => setDraft({ ...draft, expenseDate: event.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="expense-category">分類 *</Label>
              <select id="expense-category" required value={draft.category} onChange={event => setDraft({ ...draft, category: event.target.value as ExpenseCategory })} className="flex h-10 w-full rounded-md border border-input bg-white px-3 text-sm">
                {expenseCategories.map(category => <option key={category} value={category}>{expenseCategoryLabels[category]}</option>)}
              </select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="expense-title">支出項目 *</Label>
            <Input id="expense-title" required maxLength={120} value={draft.title} onChange={event => setDraft({ ...draft, title: event.target.value })} placeholder="例如：店租、水電費、紙箱包材" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="expense-amount">金額（新台幣） *</Label>
          <Input id="expense-amount" type="number" inputMode="numeric" min={1} step={1} max={MAX_EXPENSE_AMOUNT} required value={draft.amount} onChange={event => setDraft({ ...draft, amount: event.target.value })} placeholder="輸入整數金額" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="expense-note">備註（選填）</Label>
            <Textarea id="expense-note" value={draft.note} onChange={event => setDraft({ ...draft, note: event.target.value })} maxLength={1000} className="min-h-20" placeholder="補充說明" />
          </div>
        </div>
        <div className="flex justify-end gap-2 border-t border-[#F5EFE6] pt-4">
          <Button type="button" variant="outline" className="rounded-full" onClick={() => onOpenChange(false)}>取消</Button>
          <Button type="submit" disabled={pending} className="rounded-full bg-[#5FA0BE] px-6">{pending ? "儲存中…" : expense ? "儲存變更" : "記下支出"}</Button>
        </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function Expenses() {
  const [month, setMonth] = useState(monthStartInput().slice(0, 7));
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<ExpenseRow | null>(null);
  const [deletingExpense, setDeletingExpense] = useState<ExpenseRow | null>(null);
  const utils = trpc.useUtils();
  const { data: identity } = trpc.pos.auth.me.useQuery(undefined, { retry: false });
  const canManage = identity?.role === "owner" || identity?.role === "manager";
  const { data, isLoading, isError } = trpc.pos.expenses.list.useQuery({ month }, { enabled: canManage });
  const deleteMutation = trpc.pos.expenses.delete.useMutation({
    onSuccess: () => {
      toast.success("支出紀錄已刪除");
      setDeletingExpense(null);
      void utils.pos.expenses.list.invalidate();
    },
    onError: error => toast.error(error.message),
  });

  const today = taipeiDateInput();
  const defaultDate = month === today.slice(0, 7) ? today : `${month}-01`;

  if (identity && !canManage) {
    return <EmptyState title="目前角色無權查看支出記帳" description="支出資料僅提供店長與值班主管使用。" />;
  }

  return (
    <div className="space-y-5 animate-rise">
      <PageHeader
        eyebrow="MONTHLY EXPENSES"
        title="每月支出記帳"
        description="手動記下店裡的支出，清楚知道每個月花了多少。採購單、銷售與付款手續費不會自動併入。"
        actions={<Button className="rounded-full bg-[#5FA0BE]" onClick={() => { setEditingExpense(null); setDialogOpen(true); }}><Plus className="size-4" />記一筆支出</Button>}
      />

      <SectionCard>
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div>
            <div className="text-sm font-semibold text-[#5C4A3A]">選擇月份</div>
            <div className="mt-1 text-[11px] text-[#9B8F7E]">總額依支出日期歸入月份</div>
          </div>
          <div className="flex items-center gap-2">
            <CalendarDays className="size-4 text-[#B0A090]" />
            <Input type="month" value={month} onChange={event => event.target.value && setMonth(event.target.value)} className="h-10 w-[180px] rounded-xl bg-[#FBF8F2]" />
          </div>
        </div>
      </SectionCard>

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="h-32 animate-pulse rounded-[22px] bg-[#F5EFE6]" />
          <div className="h-32 animate-pulse rounded-[22px] bg-[#F5EFE6]" />
        </div>
      ) : isError ? (
        <SectionCard>
          <EmptyState title="支出資料暫時無法載入" description="請稍後再試；若問題持續，請聯絡系統管理員。" />
        </SectionCard>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <MetricCard label="本月手動登記支出" value={formatMoney(data?.total ?? 0)} hint={`${data?.count ?? 0} 筆支出紀錄`} icon={CircleDollarSign} tone="rose" />
            <MetricCard label="支出分類" value={`${data?.byCategory.length ?? 0} 類`} hint="只顯示本月有記錄的分類" icon={ReceiptText} tone="blue" />
          </div>

          <SectionCard title="分類合計" description={`${month.replace("-", " 年 ")} 月的手動支出分布`}>
            {data?.byCategory.length ? (
              <div className="grid gap-2 p-4 sm:grid-cols-2 xl:grid-cols-3 sm:p-5">
                {data.byCategory.map(item => (
                  <div key={item.category} className="flex items-center justify-between gap-3 rounded-2xl bg-[#FBF8F2] px-4 py-3">
                    <span className="text-xs font-medium text-[#7A6A5A]">{item.label}</span>
                    <span className="font-display text-sm font-bold tabular-nums text-[#5C4A3A]">{formatMoney(item.amount)}</span>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState compact title="這個月還沒有支出紀錄" description="新增一筆後，月總額與分類合計會自動更新。" />
            )}
          </SectionCard>

          <SectionCard title="支出明細" description={`${month.replace("-", " 年 ")} 月共 ${data?.count ?? 0} 筆`}>
            {data?.rows.length ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-sm">
                  <thead><tr className="border-b border-[#F5EFE6] text-left text-[10px] text-[#B0A090]"><th className="px-5 py-3 font-medium">日期</th><th className="px-3 py-3 font-medium">分類／項目</th><th className="px-3 py-3 font-medium">備註</th><th className="px-3 py-3 text-right font-medium">金額</th><th className="px-5 py-3 text-right font-medium">操作</th></tr></thead>
                  <tbody>
                    {data.rows.map(expense => (
                      <tr key={expense.id} className="border-b border-[#F3EDE3] hover:bg-[#FBF8F2]/60">
                        <td className="px-5 py-3 text-[11px] text-[#7A6A5A]">{formatDate(expense.expenseDate)}</td>
                        <td className="px-3 py-3"><div className="text-[11px] font-semibold text-[#5C4A3A]">{expense.title}</div><div className="mt-0.5 text-[9px] text-[#B0A090]">{expenseCategoryLabels[expense.category]}</div></td>
                        <td className="max-w-[220px] truncate px-3 py-3 text-[10px] text-[#8B7765]">{expense.note || "—"}</td>
                        <td className="px-3 py-3 text-right font-display text-xs font-semibold tabular-nums text-[#B65749]">{formatMoney(expense.amount)}</td>
                        <td className="px-5 py-3"><div className="flex justify-end gap-1"><Button variant="ghost" size="icon" aria-label={`編輯 ${expense.title}`} onClick={() => { setEditingExpense(expense); setDialogOpen(true); }}><Pencil className="size-3.5" /></Button><Button variant="ghost" size="icon" aria-label={`刪除 ${expense.title}`} onClick={() => setDeletingExpense(expense)} className="text-[#B65749] hover:bg-[#FFF3F0]"><Trash2 className="size-3.5" /></Button></div></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState title="這個月還沒有支出紀錄" description="按「記一筆支出」開始記帳，只有手動登記的項目會計入月支出。" />
            )}
          </SectionCard>
        </>
      )}

      <ExpenseDialog open={dialogOpen} onOpenChange={setDialogOpen} expense={editingExpense} defaultDate={defaultDate} />
      <AlertDialog open={Boolean(deletingExpense)} onOpenChange={open => !open && setDeletingExpense(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>刪除這筆支出？</AlertDialogTitle>
            <AlertDialogDescription>{deletingExpense ? `${deletingExpense.title} · ${formatMoney(deletingExpense.amount)}。刪除後會從該月合計移除。` : ""}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction onClick={event => { event.preventDefault(); if (deletingExpense) deleteMutation.mutate({ id: deletingExpense.id }); }} disabled={deleteMutation.isPending} className="bg-[#B65749] hover:bg-[#98473D]">{deleteMutation.isPending ? "刪除中…" : "確認刪除"}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
