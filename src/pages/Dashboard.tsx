import { Link } from "wouter";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  ClipboardList,
  Coins,
  CreditCard,
  PackagePlus,
  ReceiptText,
  ShoppingBasket,
  Sparkles,
  TrendingUp,
  Users,
  WalletCards,
} from "lucide-react";
import { BrandMark } from "@/components/pos/BrandMark";
import { EmptyState, MetricCard, PageHeader, SectionCard, StatusBadge } from "@/components/pos/Shared";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { trpc } from "@/lib/trpc";
import { formatMoney, formatNumber, formatTime, paymentLabels, paymentShortLabels } from "@/lib/pos-utils";

const paymentColors: Record<string, string> = {
  cash: "#5FA0BE",
  card: "#5B8FA6",
  linepay: "#8B7BB5",
  transfer: "#B98226",
  store_credit: "#7E9E8A",
};

function greeting() {
  const hour = Number(
    new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Taipei", hour: "2-digit", hour12: false }).format(new Date())
  );
  if (hour < 11) return "早安";
  if (hour < 17) return "午安";
  return "晚安";
}

function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: Array<{ value?: number }>; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-[#E8DDD0] bg-[#FFFDF8] px-3 py-2 shadow-lg">
      <div className="text-[10px] text-[#8B7765]">{label}</div>
      <div className="mt-1 font-display text-sm font-bold tabular-nums text-[#5FA0BE]">{formatMoney(Number(payload[0]?.value ?? 0))}</div>
    </div>
  );
}

export default function Dashboard() {
  const { data, isLoading } = trpc.pos.dashboard.get.useQuery(undefined, { refetchOnWindowFocus: true });
  const metrics = data?.metrics;

  if (isLoading) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-12 w-72" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-[132px] rounded-[22px]" />
          ))}
        </div>
        <Skeleton className="h-[360px] rounded-[22px]" />
      </div>
    );
  }

  const shift = data?.currentShift;
  const totalPayment = data?.paymentMix.reduce((sum, item) => sum + item.total, 0) ?? 0;

  return (
    <div className="space-y-5 animate-rise">
      <PageHeader
        eyebrow="BEARSTAR DAILY"
        title={`${greeting()}，店長。`}
        description="今天的門市已經開始轉動。先看看數字，再決定下一個小動作。"
        actions={
          <>
            <Link href="/reports">
              <Button variant="outline" className="rounded-full border-[#E8DDD0] bg-[#FFFDF8] text-[#7A6A5A]">
                <TrendingUp className="size-4" />
                看完整報表
              </Button>
            </Link>
            <Link href="/pos">
              <Button className="rounded-full bg-[#5FA0BE] px-5 shadow-none hover:bg-[#5FA0BE]">
                <ShoppingBasket className="size-4" />
                開始收銀
              </Button>
            </Link>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="今日營收" value={formatMoney(metrics?.revenue)} hint="已扣除退貨" icon={Coins} tone="green" />
        <MetricCard label="今日訂單" value={`${formatNumber(metrics?.orders)} 筆`} hint={`客單價 ${formatMoney(metrics?.averageTicket)}`} icon={ReceiptText} tone="gold" />
        <MetricCard label="今日毛利" value={formatMoney(metrics?.grossProfit)} hint={`毛利率 ${metrics?.grossMargin ?? 0}%`} icon={TrendingUp} tone="blue" />
        <MetricCard label="待補貨商品" value={`${data?.lowStockCount ?? 0} 項`} hint={`另有 ${data?.pendingPurchaseCount ?? 0} 張採購單待收`} icon={AlertTriangle} tone={Number(data?.lowStockCount) > 0 ? "rose" : "green"} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-[#E8DDD0] bg-[#FFFDF8] p-4">
          <div className="text-[10px] font-medium text-[#8B7765]">今日一般用品淨銷售</div>
          <div className="mt-1 font-display text-xl font-bold tabular-nums text-[#5FA0BE]">{formatMoney(metrics?.supplyRevenue)}</div>
        </div>
        <div className="rounded-2xl border border-[#E8DDD0] bg-[#FFFDF8] p-4">
          <div className="text-[10px] font-medium text-[#8B7765]">今日活體金絲熊淨銷售</div>
          <div className="mt-1 font-display text-xl font-bold tabular-nums text-[#B65749]">{formatMoney(metrics?.liveAnimalRevenue)}</div>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.55fr_0.85fr]">
        <SectionCard
          title="近七日營收"
          description="扣除退貨後的每日實收，週末通常會慢慢長高。"
          action={
            <div className="flex items-center gap-2 text-[11px] font-medium text-[#7A6A5A]">
              <span className="size-2 rounded-full bg-[#5FA0BE]" />
              實收營收
            </div>
          }
        >
          <div className="h-[310px] px-3 pb-4 pt-5 sm:px-5">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data?.trend ?? []} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="dashboardRevenue" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#5FA0BE" stopOpacity={0.24} />
                    <stop offset="100%" stopColor="#5FA0BE" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="#F5EFE6" strokeDasharray="4 6" />
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: "#9B8F7E" }} dy={8} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: "#9B8F7E" }} tickFormatter={value => `${Math.round(Number(value) / 1000)}k`} width={48} />
                <Tooltip content={<ChartTooltip />} cursor={{ stroke: "#E8DDD0", strokeDasharray: "3 4" }} />
                <Area type="monotone" dataKey="revenue" stroke="#5FA0BE" strokeWidth={2.6} fill="url(#dashboardRevenue)" activeDot={{ r: 4, fill: "#F5C842", stroke: "#5FA0BE", strokeWidth: 2 }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard title="今日班次" description="現金與來客，都收在這一班裡。">
          {shift ? (
            <div className="flex h-[calc(100%-64px)] flex-col px-5 pb-5 pt-4">
              <div className="rounded-2xl bg-[#5FA0BE] p-5 text-[#FFFDF8]">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-[11px] text-[#EAF4FA]">
                    <span className="size-2 animate-soft-pulse rounded-full bg-[#8ED39B]" />
                    進行中 · {shift.staffName}
                  </div>
                  <WalletCards className="size-4 text-[#D8EBF5]" />
                </div>
                <div className="mt-5 font-display text-[32px] font-bold tracking-[-0.04em] tabular-nums">{formatMoney(shift.cashSales)}</div>
                <div className="mt-1 text-[10px] text-[#D8EBF5]">本班現金銷售</div>
                <div className="mt-5 grid grid-cols-2 gap-3 border-t border-white/10 pt-4">
                  <div>
                    <div className="text-[9px] text-[#D8EBF5]">開班零用金</div>
                    <div className="mt-1 font-display text-sm font-semibold tabular-nums">{formatMoney(shift.openingFloat)}</div>
                  </div>
                  <div>
                    <div className="text-[9px] text-[#D8EBF5]">預估現金</div>
                    <div className="mt-1 font-display text-sm font-semibold tabular-nums">{formatMoney(shift.expectedCash)}</div>
                  </div>
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between text-[11px] text-[#8B7765]">
                <span>開班時間 {formatTime(shift.openedAt)}</span>
                <span>{shift.ordersCount} 筆 · {formatMoney(shift.totalSales)}</span>
              </div>
              <div className="mt-auto flex gap-2 pt-4">
                <Link href="/shifts" className="flex-1">
                  <Button variant="outline" className="w-full rounded-full border-[#E8DDD0] text-[#7A6A5A]">
                    班次明細
                  </Button>
                </Link>
                <Link href="/pos" className="flex-1">
                  <Button className="w-full rounded-full bg-[#F5C842] text-[#5C4A3A] hover:bg-[#EAB247]">去收銀</Button>
                </Link>
              </div>
            </div>
          ) : (
            <EmptyState
              icon={WalletCards}
              title="今天還沒開班"
              description="開班後就能開始收銀，系統會自動統計現金與訂單。"
              action={
                <Link href="/shifts">
                  <Button className="rounded-full bg-[#5FA0BE]">前往開班</Button>
                </Link>
              }
            />
          )}
        </SectionCard>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.45fr_0.9fr_0.9fr]">
        <SectionCard
          title="最近交易"
          description="剛剛發生的小小相遇。"
          action={
            <Link href="/sales" className="flex items-center gap-1 text-[11px] font-semibold text-[#5FA0BE] hover:underline">
              全部紀錄 <ArrowRight className="size-3" />
            </Link>
          }
        >
          {data?.recentSales.length ? (
            <div className="divide-y divide-[#F5EFE6] px-5 pb-3 sm:px-6">
              {data.recentSales.map(sale => (
                <Link key={sale.id} href="/sales" className="flex items-center gap-3 py-3 transition-colors hover:bg-[#FBF8F2]/60">
                  <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#F5EFE6] font-display text-[11px] font-bold text-[#5FA0BE]">
                    {formatTime(sale.createdAt).slice(0, 2)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-xs font-semibold text-[#5C4A3A]">{sale.customerName || "散客"}</span>
                      <span className="text-[9px] text-[#B0A090]">{sale.saleNo.slice(-4)}</span>
                    </div>
                    <div className="mt-0.5 text-[10px] text-[#9B8F7E]">
                      {sale.staffName} · {paymentShortLabels[sale.paymentMethod]} · {formatTime(sale.createdAt)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-display text-xs font-bold tabular-nums text-[#5C4A3A]">{formatMoney(sale.total)}</div>
                    {sale.status !== "completed" && <StatusBadge status={sale.status} className="mt-1 scale-90" />}
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState compact title="還沒有交易" description="第一筆交易，會從收銀台開始。" />
          )}
        </SectionCard>

        <SectionCard title="今日熱銷" description="大家今天帶走了什麼？">
          {data?.topProducts.length ? (
            <div className="space-y-4 px-5 pb-5 pt-4 sm:px-6">
              {data.topProducts.map((product, index) => (
                <div key={product.productId} className="flex items-center gap-3">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-[#F5EFE6] font-display text-[10px] font-bold text-[#7A6A5A]">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-semibold text-[#5C4A3A]">{product.name}</div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[#F5EFE6]">
                      <div
                        className="h-full rounded-full bg-[#F5C842]"
                        style={{ width: `${Math.max(12, (product.quantity / Math.max(1, data.topProducts[0].quantity)) * 100)}%` }}
                      />
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-display text-xs font-bold tabular-nums text-[#5C4A3A]">{product.quantity}</div>
                    <div className="text-[9px] text-[#B0A090]">件</div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState compact title="今天還沒有熱銷品" description="結帳後，商品排行會出現在這裡。" />
          )}
        </SectionCard>

        <SectionCard
          title="付款方式"
          description={`今日實收 ${formatMoney(totalPayment)}`}
        >
          {data?.paymentMix.length ? (
            <div className="px-5 pb-5 pt-2 sm:px-6">
              <div className="relative h-[170px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={data.paymentMix} dataKey="total" nameKey="method" innerRadius={52} outerRadius={72} paddingAngle={3} stroke="none">
                      {data.paymentMix.map(item => (
                        <Cell key={item.method} fill={paymentColors[item.method] ?? "#E8DDD0"} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value: number, name: string) => [formatMoney(value), paymentLabels[name] ?? name]}
                      contentStyle={{ borderRadius: 12, borderColor: "#E8DDD0", fontSize: 11 }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 grid place-items-center">
                  <div className="text-center">
                    <div className="font-display text-lg font-bold tabular-nums text-[#5C4A3A]">{data.paymentMix.length}</div>
                    <div className="text-[9px] text-[#B0A090]">種付款</div>
                  </div>
                </div>
              </div>
              <div className="mt-1 space-y-2">
                {data.paymentMix.map(item => (
                  <div key={item.method} className="flex items-center gap-2 text-[11px]">
                    <span className="size-2 rounded-full" style={{ backgroundColor: paymentColors[item.method] ?? "#E8DDD0" }} />
                    <span className="flex-1 text-[#7A6A5A]">{paymentLabels[item.method] ?? item.method}</span>
                    <span className="font-display font-semibold tabular-nums text-[#5C4A3A]">{formatMoney(item.total)}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <EmptyState compact title="還沒有付款紀錄" />
          )}
        </SectionCard>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">
        <SectionCard
          title="需要補貨"
          description="低於安全庫存的商品，先放進採購清單。"
          action={
            <Link href="/inventory" className="flex items-center gap-1 text-[11px] font-semibold text-[#5FA0BE] hover:underline">
              庫存管理 <ArrowRight className="size-3" />
            </Link>
          }
        >
          {data?.lowStock.length ? (
            <div className="grid gap-2 px-5 pb-5 pt-3 sm:grid-cols-2 sm:px-6">
              {data.lowStock.map(product => (
                <div key={product.id} className="flex items-center gap-3 rounded-xl border border-[#F0E2D4] bg-[#FBF8F2] p-3">
                  <div className="grid size-8 place-items-center rounded-lg bg-[#F8E5DF] text-[#B65749]">
                    <AlertTriangle className="size-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-semibold text-[#5C4A3A]">{product.name}</div>
                    <div className="mt-0.5 text-[10px] text-[#B0A090]">安全庫存 {product.safetyStock} {product.unit}</div>
                  </div>
                  <span className="font-display text-xs font-bold tabular-nums text-[#B65749]">{product.stock}</span>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState compact icon={Sparkles} title="庫存很健康" description="目前沒有低於安全庫存的商品。" />
          )}
        </SectionCard>

        <SectionCard title="今日快速動作" description="把常用的事，放在手邊。">
          <div className="grid gap-2 px-5 pb-5 pt-3 sm:grid-cols-2 sm:px-6">
            {[
              { label: "新增商品", note: "建立一個新品項", href: "/products", icon: PackagePlus, tone: "bg-[#EAF4FA] text-[#5FA0BE]" },
              { label: "新增會員", note: "留下熟客資料", href: "/customers", icon: Users, tone: "bg-[#FBF1DD] text-[#986A1E]" },
              { label: "採購進貨", note: "補齊店裡的好物", href: "/purchases", icon: ClipboardList, tone: "bg-[#E7EEF2] text-[#4C748A]" },
              { label: "查看班次", note: "對一下今天的現金", href: "/shifts", icon: Banknote, tone: "bg-[#F8E5DF] text-[#AD5548]" },
            ].map(item => (
              <Link key={item.label} href={item.href} className="group flex items-center gap-3 rounded-xl border border-[#F5EFE6] p-3 transition-all hover:-translate-y-0.5 hover:border-[#E8DDD0] hover:bg-[#FFFDF8]">
                <div className={`grid size-9 place-items-center rounded-xl ${item.tone}`}>
                  <item.icon className="size-4" strokeWidth={1.8} />
                </div>
                <div>
                  <div className="text-xs font-semibold text-[#5C4A3A]">{item.label}</div>
                  <div className="mt-0.5 text-[10px] text-[#B0A090]">{item.note}</div>
                </div>
              </Link>
            ))}
          </div>
          <div className="mx-5 mb-5 flex items-center gap-3 rounded-2xl bg-[#F2A8BC]/30 p-4 sm:mx-6">
            <BrandMark size={36} />
            <div>
              <div className="text-[11px] font-semibold text-[#6B4A2C]">今天也辛苦了。</div>
              <div className="mt-0.5 text-[10px] leading-4 text-[#9A7655]">記得喝水，毛孩們也在等你回家。</div>
            </div>
            <CreditCard className="ml-auto size-4 text-[#B98A5D]" />
          </div>
        </SectionCard>
      </div>
    </div>
  );
}
