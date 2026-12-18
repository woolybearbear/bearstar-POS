import { useAuth } from "@/_core/hooks/useAuth";
import { BrandMark, Wordmark } from "@/components/pos/BrandMark";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { formatMoney, initials } from "@/lib/pos-utils";
import {
  BarChart3,
  Boxes,
  ChevronRight,
  ClipboardList,
  CircleDollarSign,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  PackageCheck,
  ReceiptText,
  Settings,
  ShoppingBasket,
  Store,
  Truck,
  Users,
  WalletCards,
  type LucideIcon,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";

type NavItem = { label: string; path: string; icon: LucideIcon; exact?: boolean; managersOnly?: boolean };
type NavGroup = { label: string; items: NavItem[] };

function getRoleLabel(email: string | null | undefined, role: string | undefined) {
  const normalizedEmail = email?.trim().toLowerCase();
  return role === "owner" || normalizedEmail === "bearstarlab@gmail.com"
    ? "闆娘"
    : role
      ? "店員"
      : null;
}

const navGroups: NavGroup[] = [
  {
    label: "工作台",
    items: [
      { label: "營運總覽", path: "/", icon: LayoutDashboard, exact: true },
      { label: "收銀結帳", path: "/pos", icon: ShoppingBasket },
    ],
  },
  {
    label: "門市管理",
    items: [
      { label: "銷售紀錄", path: "/sales", icon: ReceiptText },
      { label: "商品管理", path: "/products", icon: Package },
      { label: "庫存管理", path: "/inventory", icon: Boxes },
      { label: "會員管理", path: "/customers", icon: Users },
    ],
  },
  {
    label: "營運管理",
    items: [
      { label: "供應商", path: "/suppliers", icon: Truck },
      { label: "採購進貨", path: "/purchases", icon: ClipboardList },
      { label: "客人預購單", path: "/preorders", icon: PackageCheck },
      { label: "現金班次", path: "/shifts", icon: WalletCards },
      { label: "營運報表", path: "/reports", icon: BarChart3 },
      { label: "支出記帳", path: "/expenses", icon: CircleDollarSign, managersOnly: true },
      { label: "系統設定", path: "/settings", icon: Settings },
    ],
  },
];

const pageMeta: Record<string, { title: string; caption: string }> = {
  "/": { title: "營運總覽", caption: "今天的店，過得好嗎？" },
  "/pos": { title: "收銀結帳", caption: "把毛孩的日常裝進袋子裡" },
  "/sales": { title: "銷售紀錄", caption: "每一筆相遇都有紀錄" },
  "/products": { title: "商品管理", caption: "店裡的好東西，都在這裡" },
  "/inventory": { title: "庫存管理", caption: "剛好足夠，也不缺貨" },
  "/customers": { title: "會員管理", caption: "記得每一張熟客的臉" },
  "/suppliers": { title: "供應商", caption: "一起把好物帶進店裡" },
  "/purchases": { title: "採購進貨", caption: "補貨是每天的小冒險" },
  "/preorders": { title: "客人預購單", caption: "先替熟客把想要的好物留好" },
  "/shifts": { title: "現金班次", caption: "把今天的現金好好收好" },
  "/reports": { title: "營運報表", caption: "從數字裡看見門市的呼吸" },
  "/expenses": { title: "支出記帳", caption: "每一筆支出，都幫你清楚記下來" },
  "/settings": { title: "系統設定", caption: "把熊星研所調成你的樣子" },
};

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const [location] = useLocation();
  const { data: identity } = trpc.pos.auth.me.useQuery(undefined, { staleTime: 30_000 });
  const canSeeExpenses = identity?.role === "owner" || identity?.role === "manager";
  return (
    <nav className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto overscroll-contain px-1 py-2">
      {navGroups.map(group => (
        <div key={group.label}>
          <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#D8EBF5]">{group.label}</p>
          <div className="space-y-1">
            {group.items.filter(item => !item.managersOnly || canSeeExpenses).map(item => {
              const active = item.exact ? location === item.path : location === item.path || location.startsWith(`${item.path}/`);
              return (
                <Link
                  key={item.path}
                  href={item.path}
                  onClick={onNavigate}
                  className={cn(
                    "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition-all",
                    active
                      ? "bg-[#FFFDF8] text-[#5FA0BE] shadow-[0_8px_24px_-16px_rgba(0,0,0,0.6)]"
                      : "text-[#D8EBF5] hover:bg-white/8 hover:text-white"
                  )}
                >
                  <item.icon className={cn("size-[17px]", active ? "text-[#5FA0BE]" : "text-[#D8EBF5]")} strokeWidth={active ? 2.2 : 1.8} />
                  <span className="flex-1">{item.label}</span>
                  {active && <span className="size-1.5 rounded-full bg-[#F5C842]" />}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { user, logout } = useAuth();
  const { data: identity } = trpc.pos.auth.me.useQuery(undefined, { staleTime: 30_000 });
  const roleLabel = getRoleLabel(user?.email, identity?.role);
  const { data: shift } = trpc.pos.shifts.current.useQuery(undefined, { staleTime: 30_000 });
  return (
    <div className="flex h-full flex-col bg-gradient-to-b from-[#7BB8D4] to-[#5FA0BE] px-4 py-5 text-[#FFFDF8]">
      <Link href="/" onClick={onNavigate} className="flex items-center gap-3 px-1">
        <BrandMark size={44} />
        <Wordmark />
      </Link>

      <Link
        href="/pos"
        onClick={onNavigate}
        className="mt-6 flex items-center justify-between rounded-2xl bg-[#F5C842] px-4 py-3 text-[#5C4A3A] shadow-[0_12px_30px_-18px_rgba(242,184,75,0.8)] transition-transform hover:-translate-y-0.5"
      >
        <div>
          <div className="text-[11px] font-semibold tracking-wide opacity-70">快速開始</div>
          <div className="mt-0.5 text-sm font-bold">開始收銀</div>
        </div>
        <span className="grid size-8 place-items-center rounded-full bg-[#5FA0BE]/10">
          <ChevronRight className="size-4" />
        </span>
      </Link>

      <div className="mt-6 flex min-h-0 flex-1 flex-col">
        <NavList onNavigate={onNavigate} />
      </div>

      <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.055] p-3.5">
        <div className="flex items-center gap-2 text-[11px] font-medium text-[#EAF4FA]">
          <span className={cn("size-2 rounded-full", shift ? "bg-[#8ED39B]" : "bg-[#E6A99E]")} />
          {shift ? "營業中" : "尚未開班"}
        </div>
        {shift ? (
          <>
            <div className="mt-2 font-display text-lg font-semibold tabular-nums">{formatMoney(shift.cashSales)}</div>
            <div className="mt-0.5 text-[10px] text-[#D8EBF5]">本班現金銷售 · {shift.ordersCount} 筆</div>
          </>
        ) : (
          <Link href="/shifts" onClick={onNavigate} className="mt-2 block text-[11px] font-semibold text-[#F5C842] hover:underline">
            前往開班 →
          </Link>
        )}
      </div>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button className="mt-3 flex w-full items-center gap-3 rounded-2xl px-2 py-2 text-left transition-colors hover:bg-white/8">
            <Avatar className="size-9 border border-white/15">
              <AvatarFallback className="bg-[#F2A8BC] text-xs font-bold text-[#5C4A3A]">{initials(user?.name)}</AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-semibold">{user?.name || "熊星店長"}</div>
              <div className="mt-1">
                {roleLabel ? (
                  <span className="rounded-full border border-white/20 bg-white/10 px-2 py-0.5 text-[9px] font-semibold text-[#FFFDF8]">目前狀態：{roleLabel}</span>
                ) : (
                  <span className="text-[10px] text-[#D8EBF5]">正在確認登入身分…</span>
                )}
              </div>
            </div>
            <ChevronRight className="size-3.5 text-[#D8EBF5]" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuLabel>熊星研所工作台</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => void logout()}>
            <LogOut className="mr-2 size-4" />
            登出
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, logout } = useAuth();
  const { data: identity } = trpc.pos.auth.me.useQuery(undefined, { staleTime: 30_000 });
  const roleLabel = getRoleLabel(user?.email, identity?.role);
  const { data: shift } = trpc.pos.shifts.current.useQuery(undefined, { staleTime: 30_000 });
  const meta = pageMeta[location] ?? { title: "熊星研所", caption: "Hamster supply & daily goods" };
  const today = new Intl.DateTimeFormat("zh-TW", {
    timeZone: "Asia/Taipei",
    month: "long",
    day: "numeric",
    weekday: "long",
  }).format(new Date());

  return (
    <div className={cn("min-h-screen bg-[#FBF8F2]", location === "/pos" && "h-dvh overflow-hidden")}>
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[240px] lg:block">
        <SidebarContent />
      </aside>

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="w-[280px] border-0 bg-[#5FA0BE] p-0">
          <SheetTitle className="sr-only">熊星研所導覽</SheetTitle>
          <SidebarContent onNavigate={() => setMobileOpen(false)} />
        </SheetContent>
      </Sheet>

      <div className="lg:pl-[240px]">
        <header className={cn("sticky top-0 z-30 border-b border-[#E8DDD0]/80 bg-[#FBF8F2]/90 backdrop-blur-xl", location === "/pos" && "h-14")}>
          <div className={cn("flex h-[68px] items-center gap-3 px-4 sm:px-6 lg:px-8", location === "/pos" && "h-14 px-4 lg:px-5")}>
            <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileOpen(true)} aria-label="開啟導覽">
              <Menu className="size-5" />
            </Button>
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <div className="lg:hidden">
                <BrandMark size={34} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="truncate text-sm font-bold text-[#5C4A3A]">{meta.title}</h2>
                  <span className="hidden text-[11px] text-[#B0A090] sm:inline">/</span>
                  <span className="hidden truncate text-[11px] text-[#8B7765] sm:inline">{meta.caption}</span>
                </div>
                <p className="mt-0.5 text-[10px] tracking-wide text-[#B0A090]">{today}</p>
              </div>
            </div>

            <div className="hidden items-center gap-2 sm:flex">
              <div className={cn("flex items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] font-medium", shift ? "border-[#CFE0D2] bg-[#EAF4FA] text-[#2C6044]" : "border-[#EBCFC8] bg-[#F9E7E2] text-[#AD5548]")}>
                <span className={cn("size-1.5 rounded-full", shift ? "bg-[#4E9B65]" : "bg-[#C25A4D]")} />
                {shift ? `已開班 · ${shift.staffName}` : "尚未開班"}
              </div>
              <Link href="/pos">
                <Button size="sm" className="h-9 rounded-full bg-[#5FA0BE] px-4 text-[12px] shadow-none hover:bg-[#4C8EAA]">
                  <CreditCard className="size-3.5" />
                  收銀台
                </Button>
              </Link>
            </div>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="ml-1 flex items-center gap-2 rounded-full border border-[#E8DDD0] bg-[#FFFDF8] p-1 pr-2 transition-shadow hover:shadow-sm">
                  <Avatar className="size-7">
                    <AvatarFallback className="bg-[#F2A8BC] text-[10px] font-bold text-[#5C4A3A]">{initials(user?.name)}</AvatarFallback>
                  </Avatar>
                  <span className="hidden max-w-[90px] truncate text-[11px] font-semibold text-[#7A6A5A] md:inline">{user?.name || "店長"}</span>
                  {roleLabel && <span className="rounded-full bg-[#EAF4FA] px-2 py-1 text-[9px] font-semibold text-[#4C8EAA]">{roleLabel}</span>}
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuLabel className="text-xs">
                  <div className="font-semibold">{user?.name || "熊星店長"}</div>
                  <div className="mt-0.5 font-normal text-muted-foreground">{user?.email || "Manus 帳號"}</div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => void logout()}>
                  <LogOut className="mr-2 size-4" />
                  登出
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className={cn("mx-auto w-full max-w-[1580px] px-4 pb-24 pt-6 sm:px-6 lg:px-8 lg:pb-12", location === "/pos" && "h-[calc(100dvh-56px)] max-w-none overflow-hidden px-3 py-3 pb-3 sm:px-3 lg:px-4")}>{children}</main>
        <footer className={cn("mx-auto hidden w-full max-w-[1580px] items-center justify-between px-8 pb-6 text-[10px] text-[#B0A090] lg:flex", location === "/pos" && "hidden")}>
          <span className="flex items-center gap-1.5">
            <Store className="size-3" /> 熊星研所 · 為毛孩補給每一天
          </span>
          <span>POS v1.0 · 資料即時同步</span>
        </footer>
      </div>
    </div>
  );
}
