import { useMemo, useState } from "react";
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BarChart3, CalendarDays, Coins, Download, Percent, ReceiptText, RotateCcw, TrendingUp } from "lucide-react";
import { toast } from "sonner";
import { EmptyState, MetricCard, PageHeader, SectionCard, StatusBadge } from "@/components/pos/Shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { trpc } from "@/lib/trpc";
import type { ReportData } from "@/lib/api-types";
import { downloadXlsx, formatDate, formatDateTime, formatMoney, formatNumber, monthStartInput, paymentLabels, shiftDateInput, taipeiDateInput } from "@/lib/pos-utils";
import { cn } from "@/lib/utils";

const paymentColors: Record<string, string> = {
  cash: "#5FA0BE",
  card: "#5B8FA6",
  linepay: "#8B7BB5",
  transfer: "#B98226",
  store_credit: "#7E9E8A",
};

function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: Array<{ value?: number }>; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-[#E8DDD0] bg-[#FFFDF8] px-3 py-2 shadow-lg">
      <div className="text-[10px] text-[#8B7765]">{label}</div>
      <div className="mt-1 font-display text-sm font-bold tabular-nums text-[#5FA0BE]">{formatMoney(Number(payload[0]?.value ?? 0))}</div>
    </div>
  );
}

async function exportReport(data: ReportData) {
  try {
    const headers = ["單號", "日期", "會員", "店員", "付款方式", "活體金絲熊淨營收", "訂單總額", "付款手續費", "折扣", "點數折抵", "退貨", "狀態", "換貨補差額"];
    const rows = data.sales.map(sale => [
      sale.saleNo,
      formatDate(sale.createdAt),
      sale.customerName || "散客",
      sale.staffName,
      paymentLabels[sale.paymentMethod] ?? sale.paymentMethod,
      sale.liveAnimalAmount,
      sale.total,
      sale.paymentFee,
      sale.discountAmount,
      sale.pointsDiscount,
      sale.refundTotal,
      sale.status,
      sale.exchangeDifferenceAmount,
    ]);
    const currentMonthStart = monthStartInput();
    const selectedMonth = data.range.start.slice(0, 7);
    const isCurrentMonthToDate = data.range.start === currentMonthStart && data.range.end <= taipeiDateInput();
    const isMonthToDateOrFullMonth = data.range.start === `${selectedMonth}-01` && data.range.start.slice(0, 7) === data.range.end.slice(0, 7);
    const totalLabel = isCurrentMonthToDate
      ? "當月總額（扣除退貨）"
      : isMonthToDateOrFullMonth
        ? `${selectedMonth} 總額（扣除退貨）`
        : "所選期間總額（扣除退貨）";
    const totalRow: (string | number)[] = Array(headers.length).fill("");
    totalRow[0] = totalLabel;
    totalRow[6] = data.metrics.revenue;
    rows.push(totalRow);
    await downloadXlsx(
      `熊星研所_銷售報表_${data.range.start}_${data.range.end}.xlsx`,
      "銷售明細",
      headers,
      rows
    );
  } catch {
    toast.error("Excel 檔案匯出失敗，請稍後再試");
  }
}

export default function Reports() {
  const [start, setStart] = useState(monthStartInput());
  const [end, setEnd] = useState(taipeiDateInput());
  const [preset, setPreset] = useState("month");
  const { data, isLoading } = trpc.pos.reports.get.useQuery({ start, end });

  function applyPreset(value: string) {
    setPreset(value);
    const today = taipeiDateInput();
    if (value === "today") {
      setStart(today);
      setEnd(today);
    } else if (value === "7days") {
      setStart(shiftDateInput(new Date(), -6));
      setEnd(today);
    } else if (value === "30days") {
      setStart(shiftDateInput(new Date(), -29));
      setEnd(today);
    } else if (value === "month") {
      setStart(monthStartInput());
      setEnd(today);
    }
  }

  const metrics = data?.metrics;
  const totalPayment = data?.paymentMix.reduce((sum, item) => sum + item.total, 0) ?? 0;

  const stats = useMemo(
    () => [
      { label: "淨營收", value: formatMoney(metrics?.revenue), hint: `總銷售 ${formatMoney(metrics?.gross)}`, icon: Coins, tone: "green" as const },
      { label: "毛利", value: formatMoney(metrics?.grossProfit), hint: `毛利率 ${metrics?.grossMargin ?? 0}%`, icon: TrendingUp, tone: "gold" as const },
      { label: "交易筆數", value: `${formatNumber(metrics?.orders)} 筆`, hint: `客單價 ${formatMoney(metrics?.averageTicket)}`, icon: ReceiptText, tone: "blue" as const },
      { label: "折扣與退貨", value: formatMoney((metrics?.discounts ?? 0) + (metrics?.refunds ?? 0)), hint: `退貨 ${formatMoney(metrics?.refunds)}`, icon: RotateCcw, tone: "rose" as const },
    ],
    [metrics]
  );

  return (
    <div className="space-y-5 animate-rise">
      <PageHeader
        eyebrow="BUSINESS INSIGHTS"
        title="從數字裡，看見門市的呼吸"
        description="哪一天人最多、哪一類商品最受歡迎、哪一種付款方式正在長大。報表不是考試，是下一次決定的起點。"
        actions={
          <Button className="rounded-full bg-[#5FA0BE]" disabled={!data?.sales.length} onClick={() => data && void exportReport(data)}>
            <Download className="size-4" />
            匯出 Excel
          </Button>
        }
      />

      <SectionCard>
        <div className="flex flex-col gap-3 p-4 sm:p-5 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {[
              ["today", "今天"],
              ["7days", "近 7 日"],
              ["30days", "近 30 日"],
              ["month", "本月"],
              ["custom", "自訂"],
            ].map(([value, label]) => (
              <button key={value} onClick={() => applyPreset(value)} className={cn("rounded-full px-3.5 py-1.5 text-[11px] font-semibold", preset === value ? "bg-[#5FA0BE] text-[#FFFDF8]" : "bg-[#F5EFE6] text-[#7A6A5A]")}>{label}</button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <CalendarDays className="size-4 text-[#B0A090]" />
            <Input type="date" value={start} onChange={event => { setStart(event.target.value); setPreset("custom"); }} className="h-9 w-[140px] rounded-xl bg-[#FBF8F2] text-[11px]" />
            <span className="text-[10px] text-[#B0A090]">至</span>
            <Input type="date" value={end} onChange={event => { setEnd(event.target.value); setPreset("custom"); }} className="h-9 w-[140px] rounded-xl bg-[#FBF8F2] text-[11px]" />
          </div>
        </div>
      </SectionCard>

      {isLoading ? (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }).map((_, index) => <Skeleton key={index} className="h-[132px] rounded-[22px]" />)}</div>
          <Skeleton className="h-[380px] rounded-[22px]" />
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {stats.map(item => <MetricCard key={item.label} {...item} />)}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-[#E8DDD0] bg-[#FFFDF8] p-4"><div className="text-[10px] font-medium text-[#8B7765]">一般用品淨營收</div><div className="mt-1 font-display text-xl font-bold tabular-nums text-[#5FA0BE]">{formatMoney(metrics?.supplyRevenue)}</div></div>
            <div className="rounded-2xl border border-[#E8DDD0] bg-[#FFFDF8] p-4"><div className="text-[10px] font-medium text-[#8B7765]">活體金絲熊淨營收</div><div className="mt-1 font-display text-xl font-bold tabular-nums text-[#B65749]">{formatMoney(metrics?.liveAnimalRevenue)}</div></div>
          </div>

          <div className="grid gap-4 xl:grid-cols-[1.6fr_0.8fr]">
            <SectionCard title="每日營收趨勢" description={`${formatDate(start)} 至 ${formatDate(end)} 的實收營收。`} action={<div className="flex items-center gap-1.5 text-[10px] text-[#7A6A5A]"><span className="size-2 rounded-full bg-[#5FA0BE]" />淨營收</div>}>
              <div className="h-[330px] px-3 pb-4 pt-4 sm:px-5">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data?.daily ?? []} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                    <defs>
                      <linearGradient id="reportRevenue" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#5FA0BE" stopOpacity={0.22} />
                        <stop offset="100%" stopColor="#5FA0BE" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} stroke="#F5EFE6" strokeDasharray="4 6" />
                    <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: "#9B8F7E" }} dy={8} interval="preserveStartEnd" />
                    <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: "#9B8F7E" }} tickFormatter={value => `${Math.round(Number(value) / 1000)}k`} width={48} />
                    <Tooltip content={<ChartTooltip />} cursor={{ stroke: "#E8DDD0", strokeDasharray: "3 4" }} />
                    <Area type="monotone" dataKey="revenue" stroke="#5FA0BE" strokeWidth={2.6} fill="url(#reportRevenue)" activeDot={{ r: 4, fill: "#F5C842", stroke: "#5FA0BE", strokeWidth: 2 }} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </SectionCard>

            <SectionCard title="付款方式" description={`淨實收 ${formatMoney(totalPayment)}`}>
              {data?.paymentMix.length ? (
                <div className="px-5 pb-5 pt-2 sm:px-6">
                  <div className="relative h-[180px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={data.paymentMix} dataKey="total" nameKey="method" innerRadius={54} outerRadius={75} paddingAngle={3} stroke="none">
                          {data.paymentMix.map(item => <Cell key={item.method} fill={paymentColors[item.method] ?? "#E8DDD0"} />)}
                        </Pie>
                        <Tooltip formatter={(value: number, name: string) => [formatMoney(value), paymentLabels[name] ?? name]} contentStyle={{ borderRadius: 12, borderColor: "#E8DDD0", fontSize: 11 }} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="pointer-events-none absolute inset-0 grid place-items-center">
                      <div className="text-center"><div className="font-display text-xl font-bold tabular-nums text-[#5C4A3A]">{data.paymentMix.length}</div><div className="text-[9px] text-[#B0A090]">種付款</div></div>
                    </div>
                  </div>
                  <div className="space-y-2">
                    {data.paymentMix.map(item => (
                      <div key={item.method} className="flex items-center gap-2 text-[11px]">
                        <span className="size-2 rounded-full" style={{ backgroundColor: paymentColors[item.method] ?? "#E8DDD0" }} />
                        <span className="flex-1 text-[#7A6A5A]">{paymentLabels[item.method] ?? item.method}</span>
                        <span className="font-display font-semibold tabular-nums">{formatMoney(item.total)}</span>
                        <span className="w-8 text-right text-[9px] text-[#B0A090]">{totalPayment ? Math.round((item.total / totalPayment) * 100) : 0}%</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <EmptyState compact title="還沒有付款資料" />
              )}
            </SectionCard>
          </div>

          <div className="grid gap-4 xl:grid-cols-[0.9fr_1.1fr]">
            <SectionCard title="分類營收" description="哪一類商品，正在被帶回家。">
              {data?.categories.length ? (
                <div className="space-y-4 px-5 pb-5 pt-4 sm:px-6">
                  {data.categories.map((category, index) => {
                    const max = data.categories[0]?.revenue || 1;
                    return (
                      <div key={category.name}>
                        <div className="flex items-center justify-between text-[11px]">
                          <div className="flex items-center gap-2"><span className="size-2 rounded-full" style={{ backgroundColor: category.color }} /><span className="font-medium text-[#5C4A3A]">{category.name}</span></div>
                          <span className="font-display font-semibold tabular-nums">{formatMoney(category.revenue)}</span>
                        </div>
                        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[#F5EFE6]">
                          <div className="h-full rounded-full" style={{ width: `${Math.max(5, (category.revenue / max) * 100)}%`, backgroundColor: category.color, opacity: 1 - index * 0.06 }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <EmptyState compact title="還沒有分類營收" description="完成幾筆交易後，就能看出商品結構。" />
              )}
            </SectionCard>

            <SectionCard title="商品銷售排行" description="依營收排序的前 10 名。">
              {data?.topProducts.length ? (
                <div className="divide-y divide-[#F3EDE3] px-5 pb-3 sm:px-6">
                  {data.topProducts.map((product, index) => (
                    <div key={product.productId} className="flex items-center gap-3 py-3">
                      <span className={cn("grid size-7 place-items-center rounded-full font-display text-[10px] font-bold", index < 3 ? "bg-[#FBF1DD] text-[#986A1E]" : "bg-[#F5EFE6] text-[#8B7765]")}>{String(index + 1).padStart(2, "0")}</span>
                      <div className="min-w-0 flex-1"><div className="truncate text-[11px] font-medium text-[#5C4A3A]">{product.name}</div><div className="mt-0.5 text-[9px] text-[#B0A090]">售出 {product.quantity} 件</div></div>
                      <div className="font-display text-[11px] font-semibold tabular-nums text-[#5C4A3A]">{formatMoney(product.revenue)}</div>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState compact title="還沒有商品排行" />
              )}
            </SectionCard>
          </div>

          <SectionCard
            title="交易明細"
            description={`${formatNumber(data?.sales.length)} 筆交易，匯出後可交給會計或做進一步分析。`}
            action={<Button size="sm" variant="outline" className="rounded-full border-[#E8DDD0] text-[10px]" onClick={() => data && void exportReport(data)}><Download className="size-3.5" />匯出 Excel</Button>}
          >
            {data?.sales.length ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1040px] text-sm">
                  <thead><tr className="border-b border-[#F5EFE6] text-left text-[10px] uppercase tracking-wide text-[#B0A090]"><th className="px-5 py-3 font-medium">單號／日期</th><th className="px-3 py-3 font-medium">會員</th><th className="px-3 py-3 font-medium">付款</th><th className="px-3 py-3 text-right font-medium">用品淨營收</th><th className="px-3 py-3 text-right font-medium">活體淨營收</th><th className="px-3 py-3 text-right font-medium">總額</th><th className="px-3 py-3 text-right font-medium">手續費</th><th className="px-3 py-3 text-right font-medium">退貨</th><th className="px-3 py-3 text-right font-medium">毛利</th><th className="px-5 py-3 text-right font-medium">狀態</th></tr></thead>
                  <tbody>
                    {data.sales.map(sale => (
                      <tr key={sale.id} className="border-b border-[#F3EDE3] hover:bg-[#FBF8F2]/60">
                        <td className="px-5 py-3"><div className="font-display text-[11px] font-medium text-[#5C4A3A]">{sale.saleNo}</div><div className="mt-0.5 text-[9px] text-[#B0A090]">{formatDateTime(sale.createdAt)}</div></td>
                        <td className="px-3 py-3 text-[11px] text-[#7A6A5A]">{sale.customerName || "散客"}</td>
                        <td className="px-3 py-3 text-[10px] text-[#7A6A5A]">{paymentLabels[sale.paymentMethod]}</td>
                        <td className="px-3 py-3 text-right font-display text-[11px] tabular-nums">{formatMoney(sale.supplyAmount)}</td>
                        <td className="px-3 py-3 text-right font-display text-[11px] tabular-nums text-[#B65749]">{formatMoney(sale.liveAnimalAmount)}</td>
                        <td className="px-3 py-3 text-right font-display text-[11px] font-semibold tabular-nums">{formatMoney(sale.total)}</td>
                        <td className="px-3 py-3 text-right font-display text-[11px] tabular-nums text-[#8B7765]">{sale.paymentFee ? formatMoney(sale.paymentFee) : "—"}</td>
                        <td className="px-3 py-3 text-right font-display text-[11px] tabular-nums text-[#B65749]">{sale.refundTotal > 0 ? `-${formatMoney(sale.refundTotal)}` : "—"}</td>
                        <td className="px-3 py-3 text-right font-display text-[11px] tabular-nums text-[#2C6044]">{formatMoney(sale.total - sale.refundTotal - sale.costTotal)}</td>
                        <td className="px-5 py-3 text-right"><StatusBadge status={sale.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState title="這個區間還沒有交易" description="選擇其他日期，或到收銀台完成第一筆交易。" />
            )}
          </SectionCard>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-2xl border border-[#E8DDD0] bg-[#FFFDF8] p-4"><div className="flex items-center gap-2 text-[10px] text-[#8B7765]"><ReceiptText className="size-3.5" />付款手續費合計</div><div className="mt-2 font-display text-2xl font-bold tabular-nums text-[#5FA0BE]">{formatMoney(metrics?.paymentFees)}</div></div>
            <div className="rounded-2xl border border-[#E8DDD0] bg-[#FFFDF8] p-4"><div className="flex items-center gap-2 text-[10px] text-[#8B7765]"><Percent className="size-3.5" />平均毛利率</div><div className="mt-2 font-display text-2xl font-bold tabular-nums text-[#5FA0BE]">{metrics?.grossMargin ?? 0}%</div></div>
            <div className="rounded-2xl border border-[#E8DDD0] bg-[#FFFDF8] p-4"><div className="flex items-center gap-2 text-[10px] text-[#8B7765]"><BarChart3 className="size-3.5" />稅額合計</div><div className="mt-2 font-display text-2xl font-bold tabular-nums text-[#5FA0BE]">{formatMoney(metrics?.tax)}</div></div>
            <div className="rounded-2xl border border-[#E8DDD0] bg-[#FFFDF8] p-4"><div className="flex items-center gap-2 text-[10px] text-[#8B7765]"><RotateCcw className="size-3.5" />退貨筆數</div><div className="mt-2 font-display text-2xl font-bold tabular-nums text-[#B65749]">{data?.returns.length ?? 0}</div></div>
          </div>
        </>
      )}
    </div>
  );
}
