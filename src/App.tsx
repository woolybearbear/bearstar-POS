import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { lazy, Suspense } from "react";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import { useAuth } from "@/_core/hooks/useAuth";
import { AppShell } from "@/components/pos/AppShell";
import { BrandMark } from "@/components/pos/BrandMark";
import { PosStaffGate } from "@/components/pos/PosStaffGate";
import Login from "@/pages/Login";
import { Loader2 } from "lucide-react";

const Dashboard = lazy(() => import("./pages/Dashboard"));
const Pos = lazy(() => import("./pages/Pos"));
const Sales = lazy(() => import("./pages/Sales"));
const Products = lazy(() => import("./pages/Products"));
const Inventory = lazy(() => import("./pages/Inventory"));
const Customers = lazy(() => import("./pages/Customers"));
const Suppliers = lazy(() => import("./pages/Suppliers"));
const Purchases = lazy(() => import("./pages/Purchases"));
const Preorders = lazy(() => import("./pages/Preorders"));
const Shifts = lazy(() => import("./pages/Shifts"));
const Reports = lazy(() => import("./pages/Reports"));
const Expenses = lazy(() => import("./pages/Expenses"));
const Settings = lazy(() => import("./pages/Settings"));

function Splash() {
  return (
    <div className="grid min-h-screen place-items-center bg-[#FBF8F2]">
      <div className="flex flex-col items-center gap-5">
        <BrandMark size={64} className="animate-soft-pulse rounded-full" />
        <div className="flex items-center gap-2 text-xs font-medium text-[#7A6A5A]">
          <Loader2 className="size-3.5 animate-spin" />
          正在整理今天的門市…
        </div>
      </div>
    </div>
  );
}

function PageFallback() {
  return (
    <div className="grid min-h-[55vh] place-items-center">
      <div className="flex flex-col items-center gap-3">
        <BrandMark size={42} />
        <div className="flex items-center gap-2 text-[11px] text-[#8B7765]">
          <Loader2 className="size-3.5 animate-spin" />
          正在翻開這一頁…
        </div>
      </div>
    </div>
  );
}

function Router() {
  const { user, loading } = useAuth();
  if (loading) return <Splash />;
  if (!user) return <Login />;

  return (
    <PosStaffGate>
      <AppShell>
        <Suspense fallback={<PageFallback />}>
          <Switch>
            <Route path="/" component={Dashboard} />
            <Route path="/pos" component={Pos} />
            <Route path="/sales" component={Sales} />
            <Route path="/products" component={Products} />
            <Route path="/inventory" component={Inventory} />
            <Route path="/customers" component={Customers} />
            <Route path="/suppliers" component={Suppliers} />
            <Route path="/purchases" component={Purchases} />
            <Route path="/preorders" component={Preorders} />
            <Route path="/shifts" component={Shifts} />
            <Route path="/reports" component={Reports} />
            <Route path="/expenses" component={Expenses} />
            <Route path="/settings" component={Settings} />
            <Route path="/404" component={NotFound} />
            <Route component={NotFound} />
          </Switch>
        </Suspense>
      </AppShell>
    </PosStaffGate>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light">
        <TooltipProvider>
          <Toaster />
          <Router />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
