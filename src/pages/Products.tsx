import { Fragment, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, Archive, Boxes, ChevronDown, ChevronRight, Download, Layers3, Package, PackagePlus, Pencil, Plus, Search, Tag, Trash2 } from "lucide-react";
import { PageHeader, SectionCard, StockBadge, MetricCard, EmptyState } from "@/components/pos/Shared";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { trpc } from "@/lib/trpc";
import type { CategoryRow, ProductRow } from "@/lib/api-types";
import { downloadXlsx, formatMoney, formatNumber, taipeiDateInput } from "@/lib/pos-utils";
import { cn } from "@/lib/utils";

type ProductDraft = {
  name: string;
  brand: string;
  sku: string;
  barcode: string;
  categoryId: number | null;
  salesType: "supply" | "live_animal";
  price: number;
  cost: number;
  stock: number;
  safetyStock: number;
  unit: string;
  variantName: string;
  description: string;
  active: boolean;
};

const emptyDraft: ProductDraft = {
  name: "",
  brand: "",
  sku: "",
  barcode: "",
  categoryId: null,
  salesType: "supply",
  price: 0,
  cost: 0,
  stock: 0,
  safetyStock: 5,
  unit: "個",
  variantName: "",
  description: "",
  active: true,
};

type VariantDraft = {
  variantName: string;
  sku: string;
  barcode: string;
  price: number;
  cost: number;
  stock: number;
};

const newVariant = (): VariantDraft => ({ variantName: "", sku: "", barcode: "", price: 0, cost: 0, stock: 0 });

function ProductDialog({
  open,
  onOpenChange,
  product,
  categories,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product: ProductRow | null;
  categories: CategoryRow[];
}) {
  const utils = trpc.useUtils();
  const [draft, setDraft] = useState<ProductDraft>(emptyDraft);
  const [hasVariants, setHasVariants] = useState(false);
  const [variants, setVariants] = useState<VariantDraft[]>([newVariant(), newVariant()]);

  useEffect(() => {
    if (!open) return;
    setHasVariants(false);
    setVariants([newVariant(), newVariant()]);
    setDraft(
      product
        ? {
            name: product.name,
            brand: product.brand ?? "",
            sku: product.sku,
            barcode: product.barcode ?? "",
            categoryId: product.categoryId,
            salesType: product.salesType,
            price: product.price,
            cost: product.cost,
            stock: product.stock,
            safetyStock: product.safetyStock,
            unit: product.unit,
            variantName: product.variantName ?? "",
            description: product.description ?? "",
            active: product.active,
          }
        : emptyDraft
    );
  }, [open, product]);

  const createMutation = trpc.pos.products.create.useMutation({
    onSuccess: () => {
      toast.success("商品已建立");
      onOpenChange(false);
      void utils.pos.products.list.invalidate();
      void utils.pos.categories.list.invalidate();
      void utils.pos.dashboard.get.invalidate();
    },
    onError: error => toast.error(error.message),
  });
  const createVariantsMutation = trpc.pos.products.createVariants.useMutation({
    onSuccess: () => {
      toast.success("商品規格已建立");
      onOpenChange(false);
      void utils.pos.products.list.invalidate();
      void utils.pos.categories.list.invalidate();
      void utils.pos.dashboard.get.invalidate();
    },
    onError: error => toast.error(error.message),
  });
  const updateMutation = trpc.pos.products.update.useMutation({
    onSuccess: () => {
      toast.success("商品已更新");
      onOpenChange(false);
      void utils.pos.products.list.invalidate();
      void utils.pos.inventory.overview.invalidate();
      void utils.pos.dashboard.get.invalidate();
    },
    onError: error => toast.error(error.message),
  });

  function submit() {
    if (!draft.name.trim()) return toast.error("請輸入商品名稱");
    if (hasVariants) {
      if (variants.length < 2) return toast.error("規格商品至少需要兩種規格");
      if (variants.some(variant => !variant.variantName.trim() || !variant.sku.trim())) return toast.error("請填寫每個規格名稱與 SKU");
      if (variants.some(variant => variant.price < 0 || variant.cost < 0 || variant.stock < 0)) return toast.error("價格、成本與初始庫存不可為負數");
      const skuKeys = variants.map(variant => variant.sku.trim().toLowerCase());
      if (new Set(skuKeys).size !== skuKeys.length) return toast.error("每個規格的 SKU 必須不同");
      const barcodeKeys = variants.map(variant => variant.barcode.trim().toLowerCase()).filter(Boolean);
      if (new Set(barcodeKeys).size !== barcodeKeys.length) return toast.error("每個規格的條碼必須不同");
      createVariantsMutation.mutate({
        name: draft.name,
        brand: draft.brand.trim() || null,
        categoryId: draft.categoryId,
        salesType: draft.salesType,
        safetyStock: draft.safetyStock,
        unit: draft.unit,
        description: draft.description,
        variants: variants.map(variant => ({ ...variant, barcode: variant.barcode || null })),
      });
      return;
    }
    if (!draft.sku.trim()) return toast.error("請輸入 SKU");
    if (!Number.isInteger(draft.stock) || draft.stock < 0) return toast.error("目前庫存須為非負整數");
    if (draft.price < 0 || draft.cost < 0) return toast.error("售價與成本不可為負數");
    if (draft.price < draft.cost) toast.warning("售價低於成本，請再確認一次");
    if (product) {
      updateMutation.mutate({
        id: product.id,
        name: draft.name,
        brand: draft.brand.trim() || null,
        sku: draft.sku,
        barcode: draft.barcode || null,
        categoryId: draft.categoryId,
        salesType: draft.salesType,
        price: draft.price,
        cost: draft.cost,
        stock: draft.stock,
        safetyStock: draft.safetyStock,
        unit: draft.unit,
        variantName: draft.variantName || null,
        description: draft.description,
        active: draft.active,
      });
    } else {
      createMutation.mutate({
        ...draft,
        brand: draft.brand.trim() || null,
        barcode: draft.barcode || null,
        categoryId: draft.categoryId,
        description: draft.description,
        active: true,
      });
    }
  }

  const pending = createMutation.isPending || createVariantsMutation.isPending || updateMutation.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto rounded-[26px] border-[#E8DDD0] bg-[#FFFDF8] p-0 sm:max-w-2xl thin-scrollbar">
        <DialogHeader className="border-b border-[#F5EFE6] px-6 pb-4 pt-6">
          <DialogTitle className="font-serif text-2xl text-[#5C4A3A]">{product ? "編輯商品" : "新增商品"}</DialogTitle>
          <DialogDescription>{product ? "調整商品資料或此規格的價格與庫存設定。" : "輸入商品資料；有尺寸、容量或口味差異時，可一次建立多個規格。"}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 px-6 py-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label>商品名稱 *</Label>
              <Input value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} className="mt-1.5" placeholder="例：天然紙棉墊材 1kg" />
            </div>
            <div>
              <Label>品牌（選填）</Label>
              <Input value={draft.brand} onChange={event => setDraft({ ...draft, brand: event.target.value })} className="mt-1.5" placeholder="可稍後填寫品牌名稱" />
            </div>
            {!product && (
              <label className="flex items-start gap-2 rounded-xl bg-[#EAF4FA] px-3 py-3 text-[11px] text-[#5C4A3A] sm:col-span-2">
                <input type="checkbox" checked={hasVariants} onChange={event => setHasVariants(event.target.checked)} className="mt-0.5 size-4 accent-[#5FA0BE]" />
                <span><span className="font-semibold">此商品有多種規格</span><span className="ml-1 text-[#7A6A5A]">（例如尺寸、容量或口味；各規格各自管理 SKU、價格和庫存）</span></span>
              </label>
            )}
            {product?.variantGroupId && (
              <div>
                <Label>規格名稱 *</Label>
                <Input value={draft.variantName} onChange={event => setDraft({ ...draft, variantName: event.target.value })} className="mt-1.5" placeholder="例：小包／大包、草莓口味" />
              </div>
            )}
            {!hasVariants && <>
              <div>
                <Label>SKU *</Label>
                <Input value={draft.sku} onChange={event => setDraft({ ...draft, sku: event.target.value })} className="mt-1.5 font-display" placeholder="HS-BD-001" />
              </div>
              <div>
                <Label>條碼</Label>
                <Input value={draft.barcode} onChange={event => setDraft({ ...draft, barcode: event.target.value })} className="mt-1.5 font-display" placeholder="4712001000059" />
              </div>
            </>}
            <div>
              <Label>分類</Label>
              <select
                value={draft.categoryId ?? ""}
                onChange={event => setDraft({ ...draft, categoryId: event.target.value ? Number(event.target.value) : null })}
                className="mt-1.5 flex h-10 w-full rounded-md border border-input bg-white px-3 text-sm outline-none focus:border-[#5FA0BE]"
              >
                <option value="">未分類</option>
                {categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
              </select>
            </div>
            <div>
              <Label>銷售類型</Label>
              <select value={draft.salesType} onChange={event => setDraft({ ...draft, salesType: event.target.value as ProductDraft["salesType"] })} className="mt-1.5 flex h-10 w-full rounded-md border border-input bg-white px-3 text-sm outline-none focus:border-[#5FA0BE]">
                <option value="supply">一般用品</option>
                <option value="live_animal">活體金絲熊</option>
              </select>
              <p className="mt-1 text-[10px] text-[#B0A090]">報表會分開計算，結帳付款仍會合併為一筆應付總額。</p>
            </div>
            <div>
              <Label>單位</Label>
              <Input value={draft.unit} onChange={event => setDraft({ ...draft, unit: event.target.value })} className="mt-1.5" placeholder="包 / 個 / 罐" />
            </div>
            {!hasVariants && <>
              <div>
                <Label>售價（NT$）*</Label>
                <Input type="number" min={0} value={draft.price || ""} onChange={event => setDraft({ ...draft, price: Number(event.target.value) || 0 })} className="mt-1.5 font-display" />
              </div>
              <div>
                <Label>進貨成本（NT$）*</Label>
                <Input type="number" min={0} value={draft.cost || ""} onChange={event => setDraft({ ...draft, cost: Number(event.target.value) || 0 })} className="mt-1.5 font-display" />
              </div>
              <div>
                <Label>{product ? "目前庫存" : "初始庫存"}</Label>
                <Input type="number" min={0} step={1} value={draft.stock} onChange={event => setDraft({ ...draft, stock: Number(event.target.value) || 0 })} className="mt-1.5 font-display" />
                {product && <p className="mt-1 text-[10px] text-[#8B7765]">直接修改會留下庫存異動紀錄。</p>}
              </div>
            </>}
            <div>
              <Label>安全庫存</Label>
              <Input type="number" min={0} value={draft.safetyStock || ""} onChange={event => setDraft({ ...draft, safetyStock: Number(event.target.value) || 0 })} className="mt-1.5 font-display" />
            </div>
            {hasVariants && (
              <div className="space-y-3 sm:col-span-2">
                <div className="flex items-center justify-between gap-2">
                  <div><Label>商品規格</Label><p className="mt-0.5 text-[10px] text-[#8B7765]">每種規格可有不同條碼、售價、成本和初始庫存。</p></div>
                  <Button type="button" variant="outline" size="sm" className="h-8 rounded-full" disabled={variants.length >= 30} onClick={() => setVariants(current => [...current, newVariant()])}><Plus className="size-3.5" />新增規格</Button>
                </div>
                {variants.map((variant, index) => (
                  <div key={index} className="rounded-xl border border-[#E8DDD0] bg-[#FBF8F2] p-3">
                    <div className="mb-2 flex items-center justify-between"><span className="text-[11px] font-semibold text-[#5FA0BE]">規格 {index + 1}</span>{variants.length > 2 && <button type="button" onClick={() => setVariants(current => current.filter((_, row) => row !== index))} className="text-[10px] text-[#B65749]">移除</button>}</div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <div><Label className="text-[10px]">規格名稱 *</Label><Input value={variant.variantName} onChange={event => setVariants(current => current.map((item, row) => row === index ? { ...item, variantName: event.target.value } : item))} className="mt-1 h-9 bg-white" placeholder="例如：小包／原味" /></div>
                      <div><Label className="text-[10px]">SKU *</Label><Input value={variant.sku} onChange={event => setVariants(current => current.map((item, row) => row === index ? { ...item, sku: event.target.value } : item))} className="mt-1 h-9 bg-white font-display" placeholder={`HS-001-${index + 1}`} /></div>
                      <div><Label className="text-[10px]">條碼</Label><Input value={variant.barcode} onChange={event => setVariants(current => current.map((item, row) => row === index ? { ...item, barcode: event.target.value } : item))} className="mt-1 h-9 bg-white font-display" /></div>
                      <div className="grid grid-cols-3 gap-2">
                        <div><Label className="text-[10px]">售價</Label><Input type="number" min={0} value={variant.price || ""} onChange={event => setVariants(current => current.map((item, row) => row === index ? { ...item, price: Number(event.target.value) || 0 } : item))} className="mt-1 h-9 bg-white px-2 font-display" /></div>
                        <div><Label className="text-[10px]">成本</Label><Input type="number" min={0} value={variant.cost || ""} onChange={event => setVariants(current => current.map((item, row) => row === index ? { ...item, cost: Number(event.target.value) || 0 } : item))} className="mt-1 h-9 bg-white px-2 font-display" /></div>
                        <div><Label className="text-[10px]">初始庫存</Label><Input type="number" min={0} value={variant.stock || ""} onChange={event => setVariants(current => current.map((item, row) => row === index ? { ...item, stock: Number(event.target.value) || 0 } : item))} className="mt-1 h-9 bg-white px-2 font-display" /></div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div className="sm:col-span-2">
              <Label>商品說明</Label>
              <Textarea value={draft.description} onChange={event => setDraft({ ...draft, description: event.target.value })} className="mt-1.5 min-h-20" placeholder="材質、適用對象、使用方式…" />
            </div>
            {product && (
              <label className="flex items-center gap-2 text-sm text-[#7A6A5A] sm:col-span-2">
                <input type="checkbox" checked={draft.active} onChange={event => setDraft({ ...draft, active: event.target.checked })} className="size-4 accent-[#5FA0BE]" />
                在收銀台顯示這項商品
              </label>
            )}
          </div>
          {!hasVariants && draft.price > 0 && (
            <div className="rounded-xl bg-[#FBF8F2] px-3 py-2 text-[11px] text-[#7A6A5A]">
              預估毛利率 <span className="font-display font-bold text-[#5FA0BE]">{Math.round(((draft.price - draft.cost) / draft.price) * 100)}%</span>
              <span className="ml-2 text-[#B0A090]">每件毛利 {formatMoney(draft.price - draft.cost)}</span>
            </div>
          )}
        </div>
        <div className="flex justify-end gap-2 border-t border-[#F5EFE6] px-6 py-4">
          <Button variant="outline" className="rounded-full border-[#E8DDD0]" onClick={() => onOpenChange(false)}>取消</Button>
          <Button onClick={submit} disabled={pending} className="rounded-full bg-[#5FA0BE] px-6">{pending ? "儲存中…" : product ? "儲存變更" : "建立商品"}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ConvertProductDialog({ open, onOpenChange, product }: { open: boolean; onOpenChange: (open: boolean) => void; product: ProductRow | null }) {
  const utils = trpc.useUtils();
  const [name, setName] = useState("");
  const [firstVariantName, setFirstVariantName] = useState("");
  const [variants, setVariants] = useState<VariantDraft[]>([newVariant()]);

  useEffect(() => {
    if (!open || !product) return;
    setName(product.name);
    setFirstVariantName("");
    setVariants([newVariant()]);
  }, [open, product]);

  const convertMutation = trpc.pos.products.convertToVariants.useMutation({
    onSuccess: () => {
      toast.success("商品已轉成多規格");
      onOpenChange(false);
      void utils.pos.products.list.invalidate();
      void utils.pos.categories.list.invalidate();
      void utils.pos.dashboard.get.invalidate();
    },
    onError: error => toast.error(error.message),
  });

  function submit() {
    if (!product) return;
    if (!name.trim() || !firstVariantName.trim()) return toast.error("請填寫主商品名稱及原商品規格名稱");
    if (!variants.length || variants.some(variant => !variant.variantName.trim() || !variant.sku.trim())) {
      return toast.error("請填寫至少一個新增規格的名稱與 SKU");
    }
    if (variants.some(variant => variant.price < 0 || variant.cost < 0 || variant.stock < 0)) {
      return toast.error("價格、成本與庫存不可為負數");
    }
    const skuKeys = [product.sku, ...variants.map(variant => variant.sku)].map(value => value.trim().toLowerCase());
    if (new Set(skuKeys).size !== skuKeys.length) return toast.error("各規格 SKU 必須不同");
    const barcodeKeys = [product.barcode ?? "", ...variants.map(variant => variant.barcode)].map(value => value.trim().toLowerCase()).filter(Boolean);
    if (new Set(barcodeKeys).size !== barcodeKeys.length) return toast.error("各規格條碼必須不同");

    convertMutation.mutate({
      id: product.id,
      name: name.trim(),
      firstVariantName: firstVariantName.trim(),
      variants: variants.map(variant => ({ ...variant, barcode: variant.barcode.trim() || null })),
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto rounded-[26px] border-[#E8DDD0] bg-[#FFFDF8] p-0 sm:max-w-2xl thin-scrollbar">
        <DialogHeader className="border-b border-[#F5EFE6] px-6 pb-4 pt-6">
          <DialogTitle className="font-serif text-2xl text-[#5C4A3A]">將既有商品轉成多規格</DialogTitle>
          <DialogDescription>原商品會保留為第一個規格；新增規格會建立獨立 SKU 與庫存，不會改動原商品的價格、成本、庫存或交易紀錄。</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 px-6 py-5">
          <div>
            <Label>主商品名稱 *</Label>
            <Input value={name} onChange={event => setName(event.target.value)} className="mt-1.5" />
          </div>
          <div className="rounded-xl border border-[#E8DDD0] bg-[#FBF8F2] p-3">
            <div className="text-[11px] font-semibold text-[#5C4A3A]">保留原商品為第一個規格</div>
            <div className="mt-1 text-[10px] text-[#8B7765]">SKU {product?.sku} · 售價 {formatMoney(product?.price ?? 0)} · 成本 {formatMoney(product?.cost ?? 0)} · 庫存 {product?.stock ?? 0} {product?.unit}</div>
            <Label className="mt-3 block">原商品規格名稱 *</Label>
            <Input value={firstVariantName} onChange={event => setFirstVariantName(event.target.value)} className="mt-1.5 bg-white" placeholder="例：小包、80ml、原味" />
          </div>
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div><Label>新增規格 *</Label><p className="mt-0.5 text-[10px] text-[#8B7765]">會沿用原商品的品牌、分類、單位與安全庫存。</p></div>
              <Button type="button" variant="outline" size="sm" className="h-8 rounded-full" disabled={variants.length >= 29} onClick={() => setVariants(current => [...current, newVariant()])}><Plus className="size-3.5" />新增規格</Button>
            </div>
            {variants.map((variant, index) => (
              <div key={index} className="rounded-xl border border-[#E8DDD0] bg-[#FBF8F2] p-3">
                <div className="mb-2 flex items-center justify-between"><span className="text-[11px] font-semibold text-[#5FA0BE]">新規格 {index + 1}</span>{variants.length > 1 && <button type="button" onClick={() => setVariants(current => current.filter((_, row) => row !== index))} className="text-[10px] text-[#B65749]">移除</button>}</div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <div><Label className="text-[10px]">規格名稱 *</Label><Input value={variant.variantName} onChange={event => setVariants(current => current.map((item, row) => row === index ? { ...item, variantName: event.target.value } : item))} className="mt-1 h-9 bg-white" placeholder="例如：大包／薄荷口味" /></div>
                  <div><Label className="text-[10px]">SKU *</Label><Input value={variant.sku} onChange={event => setVariants(current => current.map((item, row) => row === index ? { ...item, sku: event.target.value } : item))} className="mt-1 h-9 bg-white font-display" /></div>
                  <div><Label className="text-[10px]">條碼</Label><Input value={variant.barcode} onChange={event => setVariants(current => current.map((item, row) => row === index ? { ...item, barcode: event.target.value } : item))} className="mt-1 h-9 bg-white font-display" /></div>
                  <div className="grid grid-cols-3 gap-2">
                    <div><Label className="text-[10px]">售價</Label><Input type="number" min={0} value={variant.price || ""} onChange={event => setVariants(current => current.map((item, row) => row === index ? { ...item, price: Number(event.target.value) || 0 } : item))} className="mt-1 h-9 bg-white px-2 font-display" /></div>
                    <div><Label className="text-[10px]">成本</Label><Input type="number" min={0} value={variant.cost || ""} onChange={event => setVariants(current => current.map((item, row) => row === index ? { ...item, cost: Number(event.target.value) || 0 } : item))} className="mt-1 h-9 bg-white px-2 font-display" /></div>
                    <div><Label className="text-[10px]">初始庫存</Label><Input type="number" min={0} value={variant.stock || ""} onChange={event => setVariants(current => current.map((item, row) => row === index ? { ...item, stock: Number(event.target.value) || 0 } : item))} className="mt-1 h-9 bg-white px-2 font-display" /></div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="flex justify-end gap-2 border-t border-[#F5EFE6] px-6 py-4">
          <Button variant="outline" className="rounded-full border-[#E8DDD0]" onClick={() => onOpenChange(false)}>取消</Button>
          <Button onClick={submit} disabled={convertMutation.isPending} className="rounded-full bg-[#5FA0BE] px-6">{convertMutation.isPending ? "轉換中…" : "確認轉成多規格"}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function CategoryDialog({ open, onOpenChange, categories, onDeleted }: { open: boolean; onOpenChange: (open: boolean) => void; categories: CategoryRow[]; onDeleted: (id: number) => void }) {
  const utils = trpc.useUtils();
  const [name, setName] = useState("");
  const [color, setColor] = useState("#5FA0BE");
  const [deleting, setDeleting] = useState<CategoryRow | null>(null);
  const createMutation = trpc.pos.categories.create.useMutation({
    onSuccess: () => {
      setName("");
      void utils.pos.categories.list.invalidate();
      toast.success("分類已新增");
    },
    onError: error => toast.error(error.message),
  });
  const deleteMutation = trpc.pos.categories.delete.useMutation({
    onSuccess: result => {
      onDeleted(result.id);
      setDeleting(null);
      toast.success(result.detachedProductCount > 0 ? `分類已刪除，${result.detachedProductCount} 項商品已改為未分類` : "分類已刪除");
      void utils.pos.categories.list.invalidate();
      void utils.pos.products.list.invalidate();
      void utils.pos.dashboard.get.invalidate();
    },
    onError: error => toast.error(error.message),
  });
  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="rounded-[26px] border-[#E8DDD0] bg-[#FFFDF8] sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif text-2xl">商品分類</DialogTitle>
            <DialogDescription>讓商品在收銀台上更容易被找到。</DialogDescription>
          </DialogHeader>
          <div className="max-h-[45vh] space-y-2 overflow-y-auto thin-scrollbar">
            {categories.map(category => (
              <div key={category.id} className="flex items-center gap-3 rounded-xl border border-[#F5EFE6] px-3 py-2.5">
                <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: category.color }} />
                <span className="min-w-0 flex-1 truncate text-xs font-medium text-[#5C4A3A]">{category.name}</span>
                <span className="shrink-0 text-[10px] text-[#B0A090]">{category.productCount} 項</span>
                <button
                  type="button"
                  onClick={() => setDeleting(category)}
                  aria-label={`刪除分類 ${category.name}`}
                  title="刪除分類"
                  className="grid size-9 shrink-0 place-items-center rounded-full text-[#B0A090] hover:bg-[#F9E7E2] hover:text-[#B65749]"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            ))}
          </div>
          <div className="rounded-xl bg-[#FBF8F2] p-3">
            <Label className="text-[11px] text-[#7A6A5A]">新增分類</Label>
            <div className="mt-2 flex gap-2">
              <input type="color" value={color} onChange={event => setColor(event.target.value)} className="size-9 rounded-lg border-0 bg-transparent p-0" />
              <Input value={name} onChange={event => setName(event.target.value)} placeholder="分類名稱" className="h-9 flex-1 bg-white" />
              <Button size="sm" className="h-9 rounded-lg bg-[#5FA0BE]" disabled={!name.trim() || createMutation.isPending} onClick={() => createMutation.mutate({ name, color })}>新增</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(deleting)} onOpenChange={value => { if (!value && !deleteMutation.isPending) setDeleting(null); }}>
        <AlertDialogContent className="rounded-[24px] border-[#E8DDD0] bg-[#FFFDF8]">
          <AlertDialogHeader>
            <AlertDialogTitle>確定刪除分類「{deleting?.name}」嗎？</AlertDialogTitle>
            <AlertDialogDescription>刪除分類不會刪除商品或交易紀錄。所有使用此分類的商品（包含已下架商品）會保留並改為「未分類」，依商品分類統計的報表也會反映為未分類。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-full" disabled={deleteMutation.isPending}>取消</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleteMutation.isPending}
              onClick={event => {
                event.preventDefault();
                if (deleting) deleteMutation.mutate({ id: deleting.id });
              }}
              className="rounded-full bg-[#B65749] hover:bg-[#A34C40]"
            >
              {deleteMutation.isPending ? "刪除中…" : "刪除分類"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export default function Products() {
  const utils = trpc.useUtils();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"active" | "inactive" | "all">("active");
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [lowStock, setLowStock] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<ProductRow | null>(null);
  const [deleting, setDeleting] = useState<ProductRow | null>(null);
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [converting, setConverting] = useState<ProductRow | null>(null);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});

  const { data: products, isLoading } = trpc.pos.products.list.useQuery({
    search,
    status,
    categoryId: categoryId ?? undefined,
    lowStock: lowStock || undefined,
  });
  const { data: categories } = trpc.pos.categories.list.useQuery();
  const productGroups = useMemo(() => {
    const groups = new Map<string, ProductRow[]>();
    for (const product of products ?? []) {
      const key = product.variantGroupId ?? `product-${product.id}`;
      const rows = groups.get(key) ?? [];
      rows.push(product);
      groups.set(key, rows);
    }
    return Array.from(groups.entries()).map(([key, rows]) => ({ key, rows }));
  }, [products]);

  const deleteMutation = trpc.pos.products.delete.useMutation({
    onSuccess: result => {
      toast.success(result.archived ? "商品已有交易紀錄，已改為下架" : "商品已刪除");
      setDeleting(null);
      void utils.pos.products.list.invalidate();
    },
    onError: error => toast.error(error.message),
  });

  const stats = useMemo(() => {
    const rows = products ?? [];
    return {
      count: rows.length,
      low: rows.filter(product => product.stock > 0 && product.stock <= product.safetyStock).length,
      out: rows.filter(product => product.stock <= 0).length,
      value: rows.reduce((sum, product) => sum + product.stock * product.cost, 0),
    };
  }, [products]);

  async function exportProducts() {
    if (!products?.length) return;
    try {
      await downloadXlsx(
        `熊星研所_商品庫存清單_${taipeiDateInput()}.xlsx`,
        "商品庫存",
        ["商品名稱", "規格", "SKU", "條碼", "分類", "品牌", "銷售類型", "售價", "成本", "毛利率 (%)", "目前庫存", "安全庫存", "單位", "庫存狀態", "上架狀態"],
        products.map(product => [
          product.name,
          product.variantName ?? "",
          product.sku,
          product.barcode ?? "",
          product.categoryName ?? "未分類",
          product.brand ?? "",
          product.salesType === "live_animal" ? "活體金絲熊" : "一般用品",
          product.price,
          product.cost,
          product.margin,
          product.stock,
          product.safetyStock,
          product.unit,
          product.stock <= 0 ? "缺貨" : product.stock <= product.safetyStock ? "低庫存" : "庫存足夠",
          product.active ? "上架中" : "已下架",
        ]),
      );
    } catch {
      toast.error("Excel 檔案匯出失敗，請稍後再試");
    }
  }

  return (
    <div className="space-y-5 animate-rise">
      <PageHeader
        eyebrow="PRODUCT CATALOG"
        title="店裡的好東西"
        description="多規格商品以主商品彙整；展開後可查看並編輯各規格的價格、SKU 與庫存。"
        actions={
          <>
            <Button variant="outline" className="rounded-full border-[#E8DDD0] bg-[#FFFDF8]" onClick={() => setCategoryOpen(true)}>
              <Layers3 className="size-4" />
              分類管理
            </Button>
            <Button className="rounded-full bg-[#5FA0BE]" onClick={() => { setEditing(null); setDialogOpen(true); }}>
              <PackagePlus className="size-4" />
              新增商品
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="商品品項" value={`${formatNumber(stats.count)} 項`} hint="符合目前篩選" icon={Package} tone="green" />
        <MetricCard label="低庫存" value={`${stats.low} 項`} hint={`${stats.out} 項已缺貨`} icon={AlertTriangle} tone={stats.low > 0 ? "rose" : "green"} />
        <MetricCard label="庫存成本" value={formatMoney(stats.value)} hint="以進貨成本估算" icon={Archive} tone="blue" />
        <MetricCard label="商品分類" value={`${categories?.length ?? 0} 類`} hint="在收銀台快速篩選" icon={Tag} tone="gold" />
      </div>

      <SectionCard>
        <div className="flex flex-col gap-3 border-b border-[#F5EFE6] p-4 sm:p-5 xl:flex-row xl:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#B0A090]" />
            <Input value={search} onChange={event => setSearch(event.target.value)} placeholder="搜尋商品、品牌、SKU 或條碼…" className="h-10 rounded-xl bg-[#FBF8F2] pl-10" />
          </div>
          <div className="flex flex-wrap gap-2">
            {(["active", "inactive", "all"] as const).map(value => (
              <button key={value} onClick={() => setStatus(value)} className={cn("rounded-full px-3.5 py-1.5 text-[11px] font-semibold", status === value ? "bg-[#5FA0BE] text-[#FFFDF8]" : "bg-[#F5EFE6] text-[#7A6A5A]")}>
                {value === "active" ? "上架中" : value === "inactive" ? "已下架" : "全部"}
              </button>
            ))}
            <button onClick={() => setLowStock(value => !value)} className={cn("rounded-full px-3.5 py-1.5 text-[11px] font-semibold", lowStock ? "bg-[#F8E5DF] text-[#B65749]" : "bg-[#F5EFE6] text-[#7A6A5A]")}>
              只看低庫存
            </button>
            <Button
              variant="outline"
              className="rounded-full border-[#E8DDD0] bg-[#FFFDF8] text-[11px]"
              disabled={isLoading || !products?.length}
              onClick={() => void exportProducts()}
            >
              <Download className="size-3.5" />
              匯出商品 Excel
            </Button>
          </div>
        </div>
        <div className="flex gap-2 overflow-x-auto px-4 py-3 no-scrollbar sm:px-5">
          <button onClick={() => setCategoryId(null)} className={cn("shrink-0 rounded-full px-3 py-1.5 text-[10px] font-semibold", !categoryId ? "bg-[#F5C842] text-[#5C4A3A]" : "bg-[#F5EFE6] text-[#7A6A5A]")}>全部分類</button>
          {categories?.map(category => (
            <button key={category.id} onClick={() => setCategoryId(categoryId === category.id ? null : category.id)} className={cn("shrink-0 rounded-full px-3 py-1.5 text-[10px] font-semibold", categoryId === category.id ? "bg-[#F5C842] text-[#5C4A3A]" : "bg-[#F5EFE6] text-[#7A6A5A]")}>
              {category.name} <span className="ml-1 opacity-60">{category.productCount}</span>
            </button>
          ))}
        </div>

        {isLoading ? (
          <div className="space-y-3 p-5">{Array.from({ length: 5 }).map((_, index) => <Skeleton key={index} className="h-16 rounded-xl" />)}</div>
        ) : products?.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-y border-[#F5EFE6] text-left text-[10px] uppercase tracking-wide text-[#B0A090]">
                  <th className="px-5 py-3 font-medium">商品</th>
                  <th className="px-3 py-3 font-medium">分類</th>
                  <th className="px-3 py-3 text-right font-medium">售價</th>
                  <th className="px-3 py-3 text-right font-medium">成本</th>
                  <th className="px-3 py-3 text-right font-medium">毛利率</th>
                  <th className="px-3 py-3 text-center font-medium">庫存</th>
                  <th className="px-5 py-3 text-right font-medium">操作</th>
                </tr>
              </thead>
              <tbody>
                {productGroups.map(({ key, rows }) => {
                  const product = rows[0];
                  if (product.variantGroupId) {
                    const expanded = Boolean(expandedGroups[key]);
                    const priceValues = rows.map(row => row.price);
                    const costValues = rows.map(row => row.cost);
                    const minPrice = Math.min(...priceValues);
                    const maxPrice = Math.max(...priceValues);
                    const minCost = Math.min(...costValues);
                    const maxCost = Math.max(...costValues);
                    const priceLabel = minPrice === maxPrice ? formatMoney(minPrice) : `${formatMoney(minPrice)}–${formatMoney(maxPrice)}`;
                    const costLabel = minCost === maxCost ? formatMoney(minCost) : `${formatMoney(minCost)}–${formatMoney(maxCost)}`;
                    const totalStock = rows.reduce((sum, row) => sum + row.stock, 0);
                    return (
                      <Fragment key={key}>
                        <tr className="border-b border-[#E8DDD0] bg-[#FBF8F2] transition-colors hover:bg-[#F5EFE6]">
                          <td className="min-w-[220px] px-5 py-3">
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
                          <td className="px-3 py-3"><span className="rounded-full px-2 py-1 text-[10px] font-medium" style={{ backgroundColor: `${product.categoryColor}18`, color: product.categoryColor }}>{product.categoryName}</span></td>
                          <td className="whitespace-nowrap px-3 py-3 text-right font-display text-xs font-semibold tabular-nums">{priceLabel}</td>
                          <td className="whitespace-nowrap px-3 py-3 text-right font-display text-xs tabular-nums text-[#8B7765]">{costLabel}</td>
                          <td className="px-3 py-3 text-right text-[10px] text-[#8B7765]">依規格</td>
                          <td className="px-3 py-3 text-center"><span className="font-display text-xs font-semibold tabular-nums text-[#5C4A3A]">{formatNumber(totalStock)} {product.unit}</span></td>
                          <td className="px-5 py-3 text-right"><button type="button" onClick={() => setExpandedGroups(current => ({ ...current, [key]: !current[key] }))} className="text-[10px] font-semibold text-[#5FA0BE]">{expanded ? "收合" : "管理規格"}</button></td>
                        </tr>
                        {expanded && rows.map(variant => (
                          <tr key={variant.id} className="border-b border-[#F3EDE3] transition-colors hover:bg-[#FBF8F2]/60">
                            <td className="min-w-[220px] px-5 py-3 pl-12">
                              <div className="border-l-2 border-[#D8EAF2] pl-3">
                                <div className="flex items-center gap-2">
                                  <span className="max-w-[220px] truncate text-xs font-semibold text-[#5C4A3A]">{variant.variantName || "未命名規格"}</span>
                                  {variant.salesType === "live_animal" && <span className="rounded-full bg-[#F8E5DF] px-1.5 py-0.5 text-[8px] font-medium text-[#B65749]">活體</span>}
                                  {!variant.active && <span className="rounded-full bg-[#F5EFE6] px-1.5 py-0.5 text-[8px] text-[#8B7765]">已下架</span>}
                                </div>
                                <div className="mt-0.5 max-w-[190px] truncate whitespace-nowrap font-display text-[9px] text-[#B0A090]" title={`${variant.sku}${variant.barcode ? ` · ${variant.barcode}` : ""}`}>
                                  SKU {variant.sku}{variant.barcode ? ` · ${variant.barcode}` : ""}
                                </div>
                              </div>
                            </td>
                            <td className="px-3 py-3"><span className="rounded-full px-2 py-1 text-[10px] font-medium" style={{ backgroundColor: `${variant.categoryColor}18`, color: variant.categoryColor }}>{variant.categoryName}</span></td>
                            <td className="px-3 py-3 text-right font-display text-xs font-semibold tabular-nums">{formatMoney(variant.price)}</td>
                            <td className="px-3 py-3 text-right font-display text-xs tabular-nums text-[#8B7765]">{formatMoney(variant.cost)}</td>
                            <td className="px-3 py-3 text-right"><span className={cn("font-display text-xs font-semibold tabular-nums", variant.margin >= 40 ? "text-[#2C6044]" : "text-[#986A1E]")}>{variant.margin}%</span></td>
                            <td className="px-3 py-3 text-center"><StockBadge stock={variant.stock} safetyStock={variant.safetyStock} unit={variant.unit} /></td>
                            <td className="px-5 py-3 text-right">
                              <div className="flex justify-end gap-1">
                                <button onClick={() => { setEditing(variant); setDialogOpen(true); }} className="grid size-8 place-items-center rounded-full text-[#8B7765] hover:bg-[#F5EFE6] hover:text-[#5FA0BE]" aria-label={`編輯${variant.variantName}`} title="編輯規格"><Pencil className="size-3.5" /></button>
                                <button onClick={() => setDeleting(variant)} className="grid size-8 place-items-center rounded-full text-[#B0A090] hover:bg-[#F9E7E2] hover:text-[#B65749]" aria-label={`刪除${variant.variantName}`} title="刪除規格"><Trash2 className="size-3.5" /></button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </Fragment>
                    );
                  }
                  return (
                    <tr key={product.id} className="border-b border-[#F3EDE3] transition-colors hover:bg-[#FBF8F2]/60">
                      <td className="min-w-[220px] px-5 py-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="max-w-[260px] truncate text-xs font-semibold text-[#5C4A3A]">{product.name}</span>
                            {product.salesType === "live_animal" && <span className="rounded-full bg-[#F8E5DF] px-1.5 py-0.5 text-[8px] font-medium text-[#B65749]">活體</span>}
                            {!product.active && <span className="rounded-full bg-[#F5EFE6] px-1.5 py-0.5 text-[8px] text-[#8B7765]">已下架</span>}
                          </div>
                          {product.brand && <div className="mt-0.5 max-w-[180px] truncate text-[9px] font-medium text-[#5FA0BE]">品牌：{product.brand}</div>}
                          <div className="mt-0.5 max-w-[180px] truncate whitespace-nowrap font-display text-[9px] text-[#B0A090]" title={`${product.sku}${product.barcode ? ` · ${product.barcode}` : ""}`}>
                            {product.sku}{product.barcode ? ` · ${product.barcode}` : ""}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3"><span className="rounded-full px-2 py-1 text-[10px] font-medium" style={{ backgroundColor: `${product.categoryColor}18`, color: product.categoryColor }}>{product.categoryName}</span></td>
                      <td className="px-3 py-3 text-right font-display text-xs font-semibold tabular-nums">{formatMoney(product.price)}</td>
                      <td className="px-3 py-3 text-right font-display text-xs tabular-nums text-[#8B7765]">{formatMoney(product.cost)}</td>
                      <td className="px-3 py-3 text-right"><span className={cn("font-display text-xs font-semibold tabular-nums", product.margin >= 40 ? "text-[#2C6044]" : "text-[#986A1E]")}>{product.margin}%</span></td>
                      <td className="px-3 py-3 text-center"><StockBadge stock={product.stock} safetyStock={product.safetyStock} unit={product.unit} /></td>
                      <td className="px-5 py-3 text-right">
                        <div className="flex justify-end gap-1">
                          <button onClick={() => setConverting(product)} className="flex h-8 items-center gap-1 rounded-full px-2 text-[#5FA0BE] hover:bg-[#EAF4FA]" aria-label={`將${product.name}轉成多規格`} title="將此單品轉成多規格"><Layers3 className="size-3.5" /><span className="text-[9px] font-semibold">轉規格</span></button>
                          <button onClick={() => { setEditing(product); setDialogOpen(true); }} className="grid size-8 place-items-center rounded-full text-[#8B7765] hover:bg-[#F5EFE6] hover:text-[#5FA0BE]" aria-label="編輯"><Pencil className="size-3.5" /></button>
                          <button onClick={() => setDeleting(product)} className="grid size-8 place-items-center rounded-full text-[#B0A090] hover:bg-[#F9E7E2] hover:text-[#B65749]" aria-label="刪除"><Trash2 className="size-3.5" /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title="還沒有符合的商品" description="換個篩選條件，或建立第一項商品。" action={<Button className="rounded-full bg-[#5FA0BE]" onClick={() => { setEditing(null); setDialogOpen(true); }}><Plus className="size-4" />新增商品</Button>} />
        )}
      </SectionCard>

      <ProductDialog open={dialogOpen} onOpenChange={setDialogOpen} product={editing} categories={categories ?? []} />
      <ConvertProductDialog open={Boolean(converting)} onOpenChange={open => !open && setConverting(null)} product={converting} />
      <CategoryDialog open={categoryOpen} onOpenChange={setCategoryOpen} categories={categories ?? []} onDeleted={id => setCategoryId(current => current === id ? null : current)} />

      <AlertDialog open={Boolean(deleting)} onOpenChange={open => !open && setDeleting(null)}>
        <AlertDialogContent className="rounded-[24px] border-[#E8DDD0] bg-[#FFFDF8]">
          <AlertDialogHeader>
            <AlertDialogTitle>確定要刪除「{deleting?.name}{deleting?.variantName ? ` · ${deleting.variantName}` : ""}」嗎？</AlertDialogTitle>
            <AlertDialogDescription>若商品已有交易或採購紀錄，系統會保留歷史資料並將商品改為下架，不會直接刪除。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-full">先不刪</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleting && deleteMutation.mutate({ id: deleting.id })} className="rounded-full bg-[#B65749] hover:bg-[#A34C40]">確認刪除</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
