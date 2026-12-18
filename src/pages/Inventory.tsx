import { Fragment, useMemo, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, ArrowDownToLine, ArrowUpFromLine, Boxes, ChevronDown, ChevronRight, ClipboardCheck, Download, History, PackageSearch, Search, SlidersHorizontal } from "lucide-react";
import { EmptyState, MetricCard, PageHeader, SectionCard, StockBadge } from "@/components/pos/Shared";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { trpc } from "@/lib/trpc";
import { downloadXlsx, formatDateTime, formatMoney, formatNumber, movementLabels, taipeiDateInput } from "@/lib/pos-utils";
import { cn } from "@/lib/utils";

type InventoryProduct = {
  id: number;
  name: string;
  variantGroupId?: string | null;
  brand?: string | null;
  sku: string;
  variantName?: string | null;
  stock: number;
  safetyStock: number;
  unit: string;
  cost: number;
  categoryName: string;
};

function AdjustDialog({
  product,
  staff,
  onOpenChange,
}: {
  product: InventoryProduct | null;
  staff: { id: number; name: string }[];
  onOpenChange: (open: boolean) => void;
}) {
  const utils = trpc.useUtils();
  const [direction, setDirection] = useState<"in" | "out">("in");
  const [quantity, setQuantity] = useState(1);
  const [type, setType] = useState<"adjustment" | "damage">("adjustment");
  const [note, setNote] = useState("");
  const [staffId, setStaffId] = useState<number | null>(staff[0]?.id ?? null);

  const mutation = trpc.pos.inventory.adjust.useMutation({
    onSuccess: result => {
      toast.success(`庫存已更新為 ${result.afterStock} ${product?.unit ?? ""}`);
      onOpenChange(false);
      setQuantity(1);
      setNote("");
      void utils.pos.inventory.overview.invalidate();
      void utils.pos.inventory.movements.invalidate();
      void utils.pos.products.list.invalidate();
      void utils.pos.dashboard.get.invalidate();
    },
    onError: error => toast.error(error.message),
  });

  function submit() {
    if (!product) return;
    if (!Number.isInteger(quantity) || quantity <= 0) return toast.error("數量必須是正整數");
    mutation.mutate({
      productId: product.id,
      quantity: direction === "in" ? quantity : -quantity,
      type: direction === "out" ? type : "adjustment",
      note: note || undefined,
    });
  }

  const preview = product ? (direction === "in" ? product.stock + quantity : product.stock - quantity) : 0;

  return (
    <Dialog open={Boolean(product)} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-[26px] border-[#E8DDD0] bg-[#FFFDF8] sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl">調整庫存</DialogTitle>
          <DialogDescription>{product ? `${product.name}${product.variantName ? ` · ${product.variantName}` : ""}` : ""}</DialogDescription>
        </DialogHeader>
        {product && (
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-2xl bg-[#FBF8F2] p-4">
              <div>
                <div className="text-[10px] text-[#B0A090]">目前庫存</div>
                <div className="mt-1 font-display text-2xl font-bold tabular-nums text-[#5C4A3A]">{product.stock} <span className="text-xs font-normal text-[#8B7765]">{product.unit}</span></div>
              </div>
              <div className="text-right">
                <div className="text-[10px] text-[#B0A090]">調整後</div>
                <div className={cn("mt-1 font-display text-2xl font-bold tabular-nums", preview < 0 ? "text-[#B65749]" : "text-[#5FA0BE]")}>{preview}</div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => setDirection("in")} className={cn("flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-xs font-semibold", direction === "in" ? "border-[#5FA0BE] bg-[#EAF4FA] text-[#5FA0BE]" : "border-[#E8DDD0] text-[#7A6A5A]")}>
                <ArrowDownToLine className="size-4" /> 入庫
              </button>
              <button onClick={() => setDirection("out")} className={cn("flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-xs font-semibold", direction === "out" ? "border-[#B65749] bg-[#F9E7E2] text-[#B65749]" : "border-[#E8DDD0] text-[#7A6A5A]")}>
                <ArrowUpFromLine className="size-4" /> 出庫
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>數量 *</Label>
                <Input type="number" min={1} value={quantity || ""} onChange={event => setQuantity(Number(event.target.value) || 0)} className="mt-1.5 font-display text-lg" />
              </div>
              <div>
                <Label>經手人</Label>
                <select value={staffId ?? ""} onChange={event => setStaffId(event.target.value ? Number(event.target.value) : null)} className="mt-1.5 flex h-10 w-full rounded-md border border-input bg-white px-3 text-sm">
                  <option value="">未指定</option>
                  {staff.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}
                </select>
              </div>
            </div>

            {direction === "out" && (
              <div className="grid grid-cols-2 gap-2">
                <button onClick={() => setType("adjustment")} className={cn("rounded-xl border px-3 py-2 text-[11px] font-semibold", type === "adjustment" ? "border-[#5FA0BE] bg-[#EAF4FA] text-[#5FA0BE]" : "border-[#E8DDD0] text-[#7A6A5A]")}>盤點／修正</button>
                <button onClick={() => setType("damage")} className={cn("rounded-xl border px-3 py-2 text-[11px] font-semibold", type === "damage" ? "border-[#B65749] bg-[#F9E7E2] text-[#B65749]" : "border-[#E8DDD0] text-[#7A6A5A]")}>破損報廢</button>
              </div>
            )}

            <div>
              <Label>調整原因</Label>
              <Textarea value={note} onChange={event => setNote(event.target.value)} className="mt-1.5 min-h-20" placeholder="例：開箱盤點、包裝破損、供應商補貨…" />
            </div>

            {preview < 0 && <p className="rounded-xl bg-[#F9E7E2] px-3 py-2 text-[11px] text-[#B65749]">調整後庫存不可為負數。</p>}

            <div className="flex justify-end gap-2">
              <Button variant="outline" className="rounded-full" onClick={() => onOpenChange(false)}>取消</Button>
              <Button onClick={submit} disabled={mutation.isPending || preview < 0 || quantity <= 0} className="rounded-full bg-[#5FA0BE] px-6">{mutation.isPending ? "更新中…" : "確認調整"}</Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function Inventory() {
  const [tab, setTab] = useState<"overview" | "movements">("overview");
  const [search, setSearch] = useState("");
  const [lowOnly, setLowOnly] = useState(false);
  const [adjustProduct, setAdjustProduct] = useState<InventoryProduct | null>(null);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [movementSearch, setMovementSearch] = useState("");

  const { data, isLoading } = trpc.pos.inventory.overview.useQuery();
  const { data: movements, isLoading: movementsLoading } = trpc.pos.inventory.movements.useQuery({ limit: 200 });
  const { data: staff } = trpc.pos.staff.list.useQuery({});

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (data?.products ?? []).filter(product => {
      const termMatch = !term || product.name.toLowerCase().includes(term) || (product.brand ?? "").toLowerCase().includes(term) || (product.variantName ?? "").toLowerCase().includes(term) || product.sku.toLowerCase().includes(term);
      const lowMatch = !lowOnly || product.stock <= product.safetyStock;
      return termMatch && lowMatch;
    });
  }, [data?.products, search, lowOnly]);

  const inventoryGroups = useMemo(() => {
    const visibleKeys = new Set(filtered.map(product => product.variantGroupId ?? `product-${product.id}`));
    const groups = new Map<string, InventoryProduct[]>();
    for (const product of data?.products ?? []) {
      const key = product.variantGroupId ?? `product-${product.id}`;
      const rows = groups.get(key) ?? [];
      rows.push(product);
      groups.set(key, rows);
    }
    return Array.from(groups.entries()).filter(([key]) => visibleKeys.has(key)).map(([key, rows]) => ({ key, rows }));
  }, [data?.products, filtered]);

  const filteredMovements = useMemo(() => {
    const term = movementSearch.trim().toLowerCase();
    return (movements ?? []).filter(movement => !term || movement.productName.toLowerCase().includes(term) || (movement.reference ?? "").toLowerCase().includes(term));
  }, [movements, movementSearch]);

  async function exportCurrentTab() {
    try {
      if (tab === "overview") {
        await downloadXlsx(
          `熊星研所_庫存總覽_${taipeiDateInput()}.xlsx`,
          "庫存總覽",
          ["商品", "規格", "SKU", "分類", "品牌", "目前庫存", "安全庫存", "單位", "庫存成本"],
          filtered.map(product => [
            product.name,
            product.variantName ?? "",
            product.sku,
            product.categoryName,
            product.brand ?? "",
            product.stock,
            product.safetyStock,
            product.unit,
            product.stock * product.cost,
          ]),
        );
      } else {
        await downloadXlsx(
          `熊星研所_庫存異動_${taipeiDateInput()}.xlsx`,
          "庫存異動",
          ["日期時間", "商品", "異動類型", "數量", "調整前庫存", "調整後庫存", "經手人", "參考單號", "備註"],
          filteredMovements.map(movement => [
            formatDateTime(movement.createdAt),
            movement.productName,
            movementLabels[movement.type] ?? movement.type,
            movement.quantity,
            movement.beforeStock,
            movement.afterStock,
            movement.staffName,
            movement.reference ?? "",
            movement.note ?? "",
          ]),
        );
      }
    } catch {
      toast.error("Excel 檔案匯出失敗，請稍後再試");
    }
  }

  return (
    <div className="space-y-5 animate-rise">
      <PageHeader
        eyebrow="STOCK ROOM"
        title="庫存，剛剛好就好"
        description="每一包紙棉、每一罐零食都有它的位置。盤點、補貨與報損，都留下清楚的紀錄。"
        actions={
          <div className="flex flex-wrap items-center justify-end gap-2">
            <div className="flex rounded-full border border-[#E8DDD0] bg-[#FFFDF8] p-1">
              <button onClick={() => setTab("overview")} className={cn("flex items-center gap-1.5 rounded-full px-4 py-2 text-[11px] font-semibold", tab === "overview" ? "bg-[#5FA0BE] text-[#FFFDF8]" : "text-[#7A6A5A]")}><Boxes className="size-3.5" />庫存總覽</button>
              <button onClick={() => setTab("movements")} className={cn("flex items-center gap-1.5 rounded-full px-4 py-2 text-[11px] font-semibold", tab === "movements" ? "bg-[#5FA0BE] text-[#FFFDF8]" : "text-[#7A6A5A]")}><History className="size-3.5" />異動紀錄</button>
            </div>
            <Button
              className="rounded-full bg-[#5FA0BE]"
              disabled={tab === "overview" ? isLoading || filtered.length === 0 : movementsLoading || filteredMovements.length === 0}
              onClick={() => void exportCurrentTab()}
            >
              <Download className="size-4" />
              匯出 Excel
            </Button>
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="商品品項" value={`${formatNumber(data?.summary.skuCount)} 項`} hint="上架中的 SKU" icon={Boxes} tone="green" />
        <MetricCard label="庫存總件數" value={`${formatNumber(data?.summary.totalUnits)} 件`} hint="所有商品合計" icon={PackageSearch} tone="blue" />
        <MetricCard label="庫存成本" value={formatMoney(data?.summary.inventoryValue)} hint={`零售價值 ${formatMoney(data?.summary.retailValue)}`} icon={ClipboardCheck} tone="gold" />
        <MetricCard label="需要留意" value={`${data?.summary.lowStockCount ?? 0} 項`} hint={`${data?.summary.outOfStockCount ?? 0} 項缺貨`} icon={AlertTriangle} tone={(data?.summary.lowStockCount ?? 0) > 0 ? "rose" : "green"} />
      </div>

      {tab === "overview" ? (
        <SectionCard>
          <div className="flex flex-col gap-3 border-b border-[#F5EFE6] p-4 sm:flex-row sm:items-center sm:p-5">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#B0A090]" />
              <Input value={search} onChange={event => setSearch(event.target.value)} placeholder="搜尋商品或 SKU…" className="h-10 rounded-xl bg-[#FBF8F2] pl-10" />
            </div>
            <button onClick={() => setLowOnly(value => !value)} className={cn("flex items-center justify-center gap-2 rounded-full px-4 py-2 text-[11px] font-semibold", lowOnly ? "bg-[#F8E5DF] text-[#B65749]" : "bg-[#F5EFE6] text-[#7A6A5A]")}>
              <SlidersHorizontal className="size-3.5" />
              只看低庫存
            </button>
          </div>

          {isLoading ? (
            <div className="space-y-3 p-5">{Array.from({ length: 6 }).map((_, index) => <Skeleton key={index} className="h-16 rounded-xl" />)}</div>
          ) : filtered.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead>
                  <tr className="border-b border-[#F5EFE6] text-left text-[10px] uppercase tracking-wide text-[#B0A090]">
                    <th className="px-5 py-3 font-medium">商品</th>
                    <th className="px-3 py-3 font-medium">分類</th>
                    <th className="px-3 py-3 text-center font-medium">目前庫存</th>
                    <th className="px-3 py-3 text-center font-medium">安全庫存</th>
                    <th className="px-3 py-3 text-right font-medium">庫存成本</th>
                    <th className="px-5 py-3 text-right font-medium">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {inventoryGroups.map(({ key, rows }) => {
                    const product = rows[0];
                    if (!product.variantGroupId) {
                      return (
                        <tr key={product.id} className="border-b border-[#F3EDE3] hover:bg-[#FBF8F2]/60">
                          <td className="px-5 py-3">
                            <div className="max-w-[280px] truncate text-xs font-semibold text-[#5C4A3A]">{product.name}</div>
                            <div className="mt-0.5 font-display text-[9px] text-[#B0A090]">{product.sku}</div>
                          </td>
                          <td className="px-3 py-3 text-[11px] text-[#7A6A5A]">{product.categoryName}</td>
                          <td className="px-3 py-3 text-center"><StockBadge stock={product.stock} safetyStock={product.safetyStock} unit={product.unit} /></td>
                          <td className="px-3 py-3 text-center font-display text-xs tabular-nums text-[#8B7765]">{product.safetyStock}</td>
                          <td className="px-3 py-3 text-right font-display text-xs tabular-nums text-[#5E554A]">{formatMoney(product.stock * product.cost)}</td>
                          <td className="px-5 py-3 text-right">
                            <Button size="sm" variant="outline" className="h-8 rounded-full border-[#E8DDD0] text-[10px]" onClick={() => setAdjustProduct(product)}>調整庫存</Button>
                          </td>
                        </tr>
                      );
                    }

                    const expanded = Boolean(expandedGroups[key]);
                    const totalStock = rows.reduce((sum, row) => sum + row.stock, 0);
                    const totalInventoryCost = rows.reduce((sum, row) => sum + row.stock * row.cost, 0);
                    return (
                      <Fragment key={key}>
                        <tr className="border-b border-[#E8DDD0] bg-[#FBF8F2] hover:bg-[#F5EFE6]">
                          <td className="px-5 py-3">
                            <div className="flex items-center gap-2.5">
                              <button type="button" onClick={() => setExpandedGroups(current => ({ ...current, [key]: !current[key] }))} className="grid size-7 shrink-0 place-items-center rounded-full text-[#5FA0BE] hover:bg-white" aria-label={expanded ? "收合規格" : "展開規格"}>
                                {expanded ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                              </button>
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="max-w-[230px] truncate text-xs font-semibold text-[#5C4A3A]">{product.name}</span>
                                  <span className="shrink-0 rounded-full bg-[#EAF4FA] px-2 py-0.5 text-[9px] font-semibold text-[#5FA0BE]">{rows.length} 款規格</span>
                                </div>
                                {product.brand && <div className="mt-0.5 max-w-[180px] truncate text-[9px] font-medium text-[#5FA0BE]">品牌：{product.brand}</div>}
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-3 text-[11px] text-[#7A6A5A]">{product.categoryName}</td>
                          <td className="px-3 py-3 text-center font-display text-xs font-semibold tabular-nums text-[#5C4A3A]">{formatNumber(totalStock)} {product.unit}</td>
                          <td className="px-3 py-3 text-center text-[10px] text-[#8B7765]">依規格設定</td>
                          <td className="px-3 py-3 text-right font-display text-xs tabular-nums text-[#5E554A]">{formatMoney(totalInventoryCost)}</td>
                          <td className="px-5 py-3 text-right"><button type="button" onClick={() => setExpandedGroups(current => ({ ...current, [key]: !current[key] }))} className="text-[10px] font-semibold text-[#5FA0BE]">{expanded ? "收合" : "管理規格"}</button></td>
                        </tr>
                        {expanded && rows.map(variant => (
                          <tr key={variant.id} className="border-b border-[#F3EDE3] hover:bg-[#FBF8F2]/60">
                            <td className="px-5 py-3 pl-12">
                              <div className="border-l-2 border-[#D8EAF2] pl-3">
                                <div className="max-w-[250px] truncate text-xs font-semibold text-[#5C4A3A]">{variant.variantName || "未命名規格"}</div>
                                <div className="mt-0.5 font-display text-[9px] text-[#B0A090]">SKU {variant.sku}</div>
                              </div>
                            </td>
                            <td className="px-3 py-3 text-[11px] text-[#7A6A5A]">{variant.categoryName}</td>
                            <td className="px-3 py-3 text-center"><StockBadge stock={variant.stock} safetyStock={variant.safetyStock} unit={variant.unit} /></td>
                            <td className="px-3 py-3 text-center font-display text-xs tabular-nums text-[#8B7765]">{variant.safetyStock}</td>
                            <td className="px-3 py-3 text-right font-display text-xs tabular-nums text-[#5E554A]">{formatMoney(variant.stock * variant.cost)}</td>
                            <td className="px-5 py-3 text-right">
                              <Button size="sm" variant="outline" className="h-8 rounded-full border-[#E8DDD0] text-[10px]" onClick={() => setAdjustProduct(variant)}>調整庫存</Button>
                            </td>
                          </tr>
                        ))}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState title="沒有符合的商品" description="清除搜尋或關閉低庫存篩選，看看其他商品。" />
          )}
        </SectionCard>
      ) : (
        <SectionCard>
          <div className="border-b border-[#F5EFE6] p-4 sm:p-5">
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#B0A090]" />
              <Input value={movementSearch} onChange={event => setMovementSearch(event.target.value)} placeholder="搜尋商品、單號或備註…" className="h-10 rounded-xl bg-[#FBF8F2] pl-10" />
            </div>
          </div>
          {movementsLoading ? (
            <div className="space-y-3 p-5">{Array.from({ length: 8 }).map((_, index) => <Skeleton key={index} className="h-14 rounded-xl" />)}</div>
          ) : filteredMovements.length ? (
            <div className="divide-y divide-[#F3EDE3]">
              {filteredMovements.map(movement => (
                <div key={movement.id} className="flex items-center gap-3 px-4 py-3.5 sm:px-6">
                  <div className={cn("grid size-9 shrink-0 place-items-center rounded-xl", movement.quantity > 0 ? "bg-[#EAF4FA] text-[#2C6044]" : "bg-[#F8E5DF] text-[#B65749]")}>
                    {movement.quantity > 0 ? <ArrowDownToLine className="size-4" /> : <ArrowUpFromLine className="size-4" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-xs font-semibold text-[#5C4A3A]">{movement.productName}</span>
                      <span className="rounded-full bg-[#F5EFE6] px-2 py-0.5 text-[9px] font-medium text-[#7A6A5A]">{movementLabels[movement.type] ?? movement.type}</span>
                    </div>
                    <div className="mt-1 text-[10px] text-[#B0A090]">
                      {formatDateTime(movement.createdAt)} · {movement.staffName}{movement.reference ? ` · ${movement.reference}` : ""}{movement.note ? ` · ${movement.note}` : ""}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className={cn("font-display text-sm font-bold tabular-nums", movement.quantity > 0 ? "text-[#2C6044]" : "text-[#B65749]")}>{movement.quantity > 0 ? "+" : ""}{movement.quantity}</div>
                    <div className="text-[9px] text-[#B0A090]">{movement.beforeStock} → {movement.afterStock}</div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title="還沒有庫存異動" description="進貨、銷售、退貨與盤點都會自動寫入這裡。" />
          )}
        </SectionCard>
      )}

      <AdjustDialog product={adjustProduct} staff={staff ?? []} onOpenChange={open => !open && setAdjustProduct(null)} />
    </div>
  );
}
