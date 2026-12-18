import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Coins, Palette, Pencil, Plus, ReceiptText, Save, Settings2, ShieldCheck, Store, Users } from "lucide-react";
import { PageHeader, SectionCard } from "@/components/pos/Shared";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { trpc } from "@/lib/trpc";
import type { StaffRow } from "@/lib/api-types";
import { formatMoney, roleLabels } from "@/lib/pos-utils";
import { cn } from "@/lib/utils";

type SettingsDraft = {
  storeName: string;
  taxId: string;
  phone: string;
  address: string;
  receiptFooter: string;
  taxRate: number;
  pointsRate: number;
  pointsValue: number;
  linePayFeeRateBps: number;
  lowStockThreshold: number;
  allowNegativeStock: boolean;
};

const defaultDraft: SettingsDraft = {
  storeName: "熊星研所",
  taxId: "",
  phone: "",
  address: "",
  receiptFooter: "",
  taxRate: 5,
  pointsRate: 100,
  pointsValue: 1,
  linePayFeeRateBps: 231,
  lowStockThreshold: 5,
  allowNegativeStock: false,
};

function StaffDialog({ open, onOpenChange, person }: { open: boolean; onOpenChange: (open: boolean) => void; person: StaffRow | null }) {
  const utils = trpc.useUtils();
  const [name, setName] = useState("");
  const [role, setRole] = useState<"owner" | "manager" | "cashier">("cashier");
  const [phone, setPhone] = useState("");
  const [color, setColor] = useState("#5FA0BE");
  const [active, setActive] = useState(true);

  useEffect(() => {
    if (!open) return;
    setName(person?.name ?? "");
    setRole(person?.role ?? "cashier");
    setPhone(person?.phone ?? "");
    setColor(person?.color ?? "#5FA0BE");
    setActive(person?.active ?? true);
  }, [open, person]);

  const createMutation = trpc.pos.staff.create.useMutation({
    onSuccess: () => {
      toast.success("員工已新增");
      onOpenChange(false);
      void utils.pos.staff.list.invalidate();
    },
    onError: error => toast.error(error.message),
  });
  const updateMutation = trpc.pos.staff.update.useMutation({
    onSuccess: () => {
      toast.success("員工資料已更新");
      onOpenChange(false);
      void utils.pos.staff.list.invalidate();
    },
    onError: error => toast.error(error.message),
  });

  function submit() {
    if (!name.trim()) return toast.error("請輸入員工姓名");
    if (person) updateMutation.mutate({ id: person.id, name, role, phone: phone || null, color, active });
    else createMutation.mutate({ name, role, phone: phone || null, color });
  }

  const pending = createMutation.isPending || updateMutation.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-[26px] border-[#E8DDD0] bg-[#FFFDF8] sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl">{person ? "編輯員工" : "新增員工"}</DialogTitle>
          <DialogDescription>員工資料會出現在收銀台的經手人選單。</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <Label>姓名 *</Label>
            <Input value={name} onChange={event => setName(event.target.value)} className="mt-1.5" placeholder="星醬" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>角色</Label>
              <select value={role} onChange={event => setRole(event.target.value as typeof role)} className="mt-1.5 flex h-10 w-full rounded-md border border-input bg-white px-3 text-sm">
                <option value="owner">店長</option>
                <option value="manager">值班主管</option>
                <option value="cashier">收銀店員</option>
              </select>
            </div>
            <div>
              <Label>代表色</Label>
              <div className="mt-1.5 flex h-10 items-center gap-2 rounded-md border border-input px-3"><input type="color" value={color} onChange={event => setColor(event.target.value)} className="size-6 rounded border-0 bg-transparent p-0" /><span className="font-display text-[11px] text-[#7A6A5A]">{color}</span></div>
            </div>
          </div>
          <div>
            <Label>電話</Label>
            <Input value={phone} onChange={event => setPhone(event.target.value)} className="mt-1.5" placeholder="0912-000-111" />
          </div>
          {person && (
            <label className="flex items-center gap-2 text-sm text-[#7A6A5A]">
              <input type="checkbox" checked={active} onChange={event => setActive(event.target.checked)} className="size-4 accent-[#5FA0BE]" />
              啟用這位員工
            </label>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="outline" className="rounded-full" onClick={() => onOpenChange(false)}>取消</Button>
            <Button onClick={submit} disabled={pending} className="rounded-full bg-[#5FA0BE] px-6">{pending ? "儲存中…" : person ? "儲存變更" : "新增員工"}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function Settings() {
  const utils = trpc.useUtils();
  const [tab, setTab] = useState<"store" | "rules" | "staff">("store");
  const [draft, setDraft] = useState<SettingsDraft>(defaultDraft);
  const [loaded, setLoaded] = useState(false);
  const [staffOpen, setStaffOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffRow | null>(null);
  const { data: settings, isLoading } = trpc.pos.settings.get.useQuery();
  const { data: staff, isLoading: staffLoading } = trpc.pos.staff.list.useQuery({ includeInactive: true });

  useEffect(() => {
    if (!settings) return;
    setDraft({
      storeName: settings.storeName,
      taxId: settings.taxId,
      phone: settings.phone,
      address: settings.address,
      receiptFooter: settings.receiptFooter ?? "",
      taxRate: settings.taxRate,
      pointsRate: settings.pointsRate,
      pointsValue: settings.pointsValue,
      linePayFeeRateBps: settings.linePayFeeRateBps,
      lowStockThreshold: settings.lowStockThreshold,
      allowNegativeStock: settings.allowNegativeStock,
    });
    setLoaded(true);
  }, [settings]);

  const saveMutation = trpc.pos.settings.update.useMutation({
    onSuccess: () => {
      toast.success("門市設定已儲存");
      void utils.pos.settings.get.invalidate();
      void utils.pos.dashboard.get.invalidate();
    },
    onError: error => toast.error(error.message),
  });

  function save() {
    if (!draft.storeName.trim()) return toast.error("請輸入門市名稱");
    saveMutation.mutate({ ...draft, receiptFooter: draft.receiptFooter || null });
  }

  const tabs = [
    { key: "store" as const, label: "門市資料", icon: Store },
    { key: "rules" as const, label: "營運規則", icon: Settings2 },
    { key: "staff" as const, label: "員工管理", icon: Users },
  ];

  return (
    <div className="space-y-5 animate-rise">
      <PageHeader
        eyebrow="STORE SETTINGS"
        title="把熊星研所，調成你的樣子"
        description="門市名稱、收據問候、點數規則與員工資料，都在這裡慢慢長成自己的樣子。"
        actions={<Button onClick={save} disabled={saveMutation.isPending || !loaded} className="rounded-full bg-[#5FA0BE]"><Save className="size-4" />{saveMutation.isPending ? "儲存中…" : "儲存設定"}</Button>}
      />

      <div className="flex gap-1 overflow-x-auto rounded-full border border-[#E8DDD0] bg-[#FFFDF8] p-1 no-scrollbar sm:w-fit">
        {tabs.map(item => (
          <button key={item.key} onClick={() => setTab(item.key)} className={cn("flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-[11px] font-semibold", tab === item.key ? "bg-[#5FA0BE] text-[#FFFDF8]" : "text-[#7A6A5A]")}>
            <item.icon className="size-3.5" />{item.label}
          </button>
        ))}
      </div>

      {isLoading || !loaded ? (
        <div className="space-y-4"><Skeleton className="h-52 rounded-[22px]" /><Skeleton className="h-52 rounded-[22px]" /></div>
      ) : tab === "store" ? (
        <div className="grid gap-4 xl:grid-cols-[1.15fr_0.85fr]">
          <SectionCard title="門市資料" description="這些文字會出現在收據與系統頁面。">
            <div className="grid gap-4 px-5 pb-5 pt-4 sm:grid-cols-2 sm:px-6">
              <div className="sm:col-span-2">
                <Label>門市名稱 *</Label>
                <Input value={draft.storeName} onChange={event => setDraft({ ...draft, storeName: event.target.value })} className="mt-1.5" />
              </div>
              <div>
                <Label>統一編號</Label>
                <Input value={draft.taxId} onChange={event => setDraft({ ...draft, taxId: event.target.value })} className="mt-1.5 font-display" />
              </div>
              <div>
                <Label>聯絡電話</Label>
                <Input value={draft.phone} onChange={event => setDraft({ ...draft, phone: event.target.value })} className="mt-1.5" />
              </div>
              <div className="sm:col-span-2">
                <Label>門市地址</Label>
                <Input value={draft.address} onChange={event => setDraft({ ...draft, address: event.target.value })} className="mt-1.5" />
              </div>
              <div className="sm:col-span-2">
                <Label>收據頁尾問候</Label>
                <Textarea value={draft.receiptFooter} onChange={event => setDraft({ ...draft, receiptFooter: event.target.value })} className="mt-1.5 min-h-28" placeholder="謝謝你把毛孩的日常交給熊星研所。" />
              </div>
            </div>
          </SectionCard>

          <SectionCard title="收據預覽" description="80mm 感熱紙的實際排版。">
            <div className="px-5 pb-5 pt-3 sm:px-6">
              <div className="receipt-paper rounded-xl border border-dashed border-[#E8DDD0] p-5 text-center">
                <div className="font-serif text-lg font-bold tracking-[0.16em] text-[#5FA0BE]">{draft.storeName || "熊星研所"}</div>
                <div className="mt-1 text-[8px] tracking-[0.16em] text-[#B0A090]">HAMSTER SUPPLY & DAILY GOODS</div>
                {draft.taxId && <div className="mt-2 text-[9px] text-[#7A6A5A]">統編 {draft.taxId}</div>}
                {draft.phone && <div className="mt-0.5 text-[9px] text-[#7A6A5A]">{draft.phone}</div>}
                {draft.address && <div className="mt-0.5 text-[9px] leading-4 text-[#7A6A5A]">{draft.address}</div>}
                <div className="my-3 border-t border-dashed border-[#CFC3B2]" />
                <div className="space-y-1.5 text-left text-[9px]"><div className="flex justify-between"><span className="text-[#7A6A5A]">天然紙棉墊材 1kg</span><span className="font-display font-semibold">NT$ 280</span></div><div className="flex justify-between"><span className="text-[#7A6A5A]">倉鼠綜合主食 500g</span><span className="font-display font-semibold">NT$ 320</span></div></div>
                <div className="my-3 border-t-2 border-[#5FA0BE]" />
                <div className="flex items-end justify-between"><span className="text-[10px] font-semibold">應付總額</span><span className="font-display text-xl font-extrabold text-[#5FA0BE]">NT$ 600</span></div>
                <div className="mt-3 whitespace-pre-line text-[8px] leading-4 text-[#7A6A5A]">{draft.receiptFooter || "謝謝光臨，歡迎再來。"}</div>
                <div className="mt-2 text-[7px] tracking-[0.3em] text-[#B0A090]">🐹 ✦ 🐹</div>
              </div>
            </div>
          </SectionCard>
        </div>
      ) : tab === "rules" ? (
        <div className="grid gap-4 xl:grid-cols-2">
          <SectionCard title="稅務與收據" description="售價為含稅價，稅額僅用於收據拆分。">
            <div className="space-y-4 px-5 pb-5 pt-4 sm:px-6">
              <div>
                <Label>營業稅率（%）</Label>
                <Input type="number" min={0} max={30} value={draft.taxRate || ""} onChange={event => setDraft({ ...draft, taxRate: Number(event.target.value) || 0 })} className="mt-1.5 font-display" />
                <p className="mt-1 text-[10px] text-[#B0A090]">台灣一般營業稅為 5%。結帳金額不會因稅率改變。</p>
              </div>
              <div className="rounded-2xl bg-[#FBF8F2] p-4 text-[11px] text-[#7A6A5A]"><ReceiptText className="mb-2 size-4 text-[#B98226]" />收據會自動拆分「內含稅額」，方便日後申報與對帳。</div>
            </div>
          </SectionCard>

          <SectionCard title="會員點數" description="讓回購成為一件有感覺的小事。">
            <div className="space-y-4 px-5 pb-5 pt-4 sm:px-6">
              <div className="grid grid-cols-2 gap-3">
                <div><Label>每消費多少元累積 1 點</Label><Input type="number" min={1} value={draft.pointsRate || ""} onChange={event => setDraft({ ...draft, pointsRate: Number(event.target.value) || 1 })} className="mt-1.5 font-display" /></div>
                <div><Label>1 點可折抵多少元</Label><Input type="number" min={1} value={draft.pointsValue || ""} onChange={event => setDraft({ ...draft, pointsValue: Number(event.target.value) || 1 })} className="mt-1.5 font-display" /></div>
              </div>
              <div className="rounded-2xl bg-[#FBF1DD] p-4 text-[11px] leading-5 text-[#8C641F]"><Coins className="mb-2 size-4" />目前規則：消費 {formatMoney(draft.pointsRate)} 累積 1 點，1 點折抵 {formatMoney(draft.pointsValue)}。點數折抵上限為訂單折扣後金額。</div>
            </div>
          </SectionCard>

          <SectionCard title="付款與手續費" description="LINE Pay 手續費由店家負擔並記錄，不會加到顧客應付金額。">
            <div className="space-y-4 px-5 pb-5 pt-4 sm:px-6">
              <div>
                <Label>LINE Pay 手續費率（%）</Label>
                <Input type="number" min={0} max={10} step={0.01} value={(draft.linePayFeeRateBps / 100).toFixed(2)} onChange={event => setDraft({ ...draft, linePayFeeRateBps: Math.round((Number(event.target.value) || 0) * 100) })} className="mt-1.5 font-display" />
                <p className="mt-1 text-[10px] text-[#B0A090]">目前依 2.31% 預設；每筆交易會保存當下費率與估算手續費。</p>
              </div>
            </div>
          </SectionCard>

          <SectionCard title="庫存規則" description="低庫存提醒與缺貨處理。">
            <div className="space-y-4 px-5 pb-5 pt-4 sm:px-6">
              <div>
                <Label>全域低庫存提醒門檻</Label>
                <Input type="number" min={0} value={draft.lowStockThreshold || ""} onChange={event => setDraft({ ...draft, lowStockThreshold: Number(event.target.value) || 0 })} className="mt-1.5 font-display" />
                <p className="mt-1 text-[10px] text-[#B0A090]">個別商品仍以自己的安全庫存為準；此數值可作為新商品的預設值。</p>
              </div>
              <label className="flex items-start gap-3 rounded-xl border border-[#F5EFE6] p-3 text-[11px] text-[#7A6A5A]">
                <input type="checkbox" checked={draft.allowNegativeStock} onChange={event => setDraft({ ...draft, allowNegativeStock: event.target.checked })} className="mt-0.5 size-4 accent-[#5FA0BE]" />
                <span><span className="font-semibold">允許負庫存結帳</span><br /><span className="text-[10px] text-[#B0A090]">一般建議關閉，避免帳面庫存與實際不符。</span></span>
              </label>
            </div>
          </SectionCard>

          <SectionCard title="品牌小提醒" description="這些話，會出現在日常營運裡。">
            <div className="space-y-3 px-5 pb-5 pt-4 sm:px-6">
              <div className="rounded-2xl bg-[#5FA0BE] p-5 text-[#FFFDF8]"><div className="flex items-center gap-2 text-[10px] text-[#EAF4FA]"><Palette className="size-3.5" />品牌核心</div><p className="mt-2 font-serif text-lg font-bold leading-7">為倉鼠與飼主，補給每一個溫柔的日常。</p></div>
              <div className="flex items-center gap-2 rounded-xl bg-[#FBF8F2] px-3 py-2 text-[10px] text-[#8B7765]"><ShieldCheck className="size-3.5 text-[#5FA0BE]" />所有 POS 寫入均需登入，並保留經手人與時間。</div>
            </div>
          </SectionCard>
        </div>
      ) : (
        <SectionCard
          title="員工資料"
          description="收銀台會用這些名字記錄經手人。"
          action={<Button size="sm" className="rounded-full bg-[#5FA0BE]" onClick={() => { setEditingStaff(null); setStaffOpen(true); }}><Plus className="size-3.5" />新增員工</Button>}
        >
          {staffLoading ? (
            <div className="space-y-3 p-5">{Array.from({ length: 3 }).map((_, index) => <Skeleton key={index} className="h-16 rounded-xl" />)}</div>
          ) : (
            <div className="divide-y divide-[#F3EDE3]">
              {staff?.map(person => (
                <div key={person.id} className={cn("flex items-center gap-3 px-5 py-4 sm:px-6", !person.active && "opacity-55")}>
                  <div className="grid size-10 place-items-center rounded-full font-serif text-sm font-bold text-white" style={{ backgroundColor: person.color }}>{person.name.slice(0, 2)}</div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2"><span className="text-xs font-semibold text-[#5C4A3A]">{person.name}</span><span className="rounded-full bg-[#F5EFE6] px-2 py-0.5 text-[9px] text-[#7A6A5A]">{roleLabels[person.role]}</span>{!person.active && <span className="text-[9px] text-[#B65749]">已停用</span>}</div>
                    <div className="mt-0.5 text-[10px] text-[#B0A090]">{person.phone || "未填寫電話"} · 建立於 {new Intl.DateTimeFormat("zh-TW", { timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(person.createdAt))}</div>
                  </div>
                  <button onClick={() => { setEditingStaff(person); setStaffOpen(true); }} className="grid size-8 place-items-center rounded-full text-[#8B7765] hover:bg-[#F5EFE6] hover:text-[#5FA0BE]" aria-label="編輯員工"><Pencil className="size-3.5" /></button>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      )}

      <StaffDialog open={staffOpen} onOpenChange={setStaffOpen} person={editingStaff} />
    </div>
  );
}
