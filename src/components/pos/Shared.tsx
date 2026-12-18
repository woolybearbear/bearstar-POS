import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { statusLabels } from "@/lib/pos-utils";
import { ArrowDownRight, ArrowUpRight, Minus, PackageOpen, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow && (
          <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#B98226]">{eyebrow}</div>
        )}
        <h1 className="font-serif text-[28px] font-bold leading-tight tracking-[0.02em] text-[#21352C] sm:text-[34px]">
          {title}
        </h1>
        {description && <p className="mt-2 max-w-2xl text-sm leading-6 text-[#7A6A5A]">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function SectionCard({
  children,
  className,
  title,
  description,
  action,
}: {
  children: ReactNode;
  className?: string;
  title?: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <section className={cn("rounded-[22px] border border-[#E8DDD0] bg-[#FFFDF8] shadow-[0_1px_0_rgba(33,78,59,0.04),0_12px_30px_-24px_rgba(33,78,59,0.22)]", className)}>
      {(title || action) && (
        <div className="flex items-start justify-between gap-3 px-5 pb-1 pt-5 sm:px-6">
          <div>
            {title && <h2 className="text-base font-bold text-[#5C4A3A]">{title}</h2>}
            {description && <p className="mt-1 text-xs leading-5 text-[#8B7765]">{description}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function MetricCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "green",
  trend,
}: {
  label: string;
  value: string;
  hint?: string;
  icon: LucideIcon;
  tone?: "green" | "gold" | "rose" | "blue";
  trend?: number | null;
}) {
  const tones = {
    green: "bg-[#E9F0E9] text-[#5FA0BE]",
    gold: "bg-[#FBF0D8] text-[#A76D12]",
    rose: "bg-[#F8E5DF] text-[#B65749]",
    blue: "bg-[#E7EEF2] text-[#4C748A]",
  };
  return (
    <div className="group relative overflow-hidden rounded-[22px] border border-[#E8DDD0] bg-[#FFFDF8] p-5 shadow-[0_12px_28px_-26px_rgba(33,78,59,0.35)] transition-transform duration-200 hover:-translate-y-0.5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium tracking-wide text-[#8B7765]">{label}</p>
          <p className="mt-2 font-display text-[26px] font-bold tracking-[-0.03em] text-[#21352C] tabular-nums">{value}</p>
        </div>
        <div className={cn("grid size-10 place-items-center rounded-2xl", tones[tone])}>
          <Icon className="size-[18px]" strokeWidth={1.8} />
        </div>
      </div>
      <div className="mt-3 flex items-center gap-1.5 text-[11px] text-[#8B7765]">
        {typeof trend === "number" && (
          <span
            className={cn(
              "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-semibold",
              trend > 0 ? "bg-[#E9F0E9] text-[#5FA0BE]" : trend < 0 ? "bg-[#F8E5DF] text-[#B65749]" : "bg-[#F1ECE3] text-[#7A6A5A]"
            )}
          >
            {trend > 0 ? <ArrowUpRight className="size-3" /> : trend < 0 ? <ArrowDownRight className="size-3" /> : <Minus className="size-3" />}
            {Math.abs(trend)}%
          </span>
        )}
        {hint && <span>{hint}</span>}
      </div>
      <div className="pointer-events-none absolute -bottom-6 -right-5 size-20 rounded-full bg-[#F6EFE3] opacity-60 transition-transform duration-500 group-hover:scale-125" />
    </div>
  );
}

export function StatusBadge({ status, className, label }: { status: string; className?: string; label?: string }) {
  const style =
    status === "completed" || status === "received" || status === "closed" || status === "picked_up"
      ? "border-[#CFE0D2] bg-[#EAF4FA] text-[#2C6044]"
      : status === "partially_refunded" || status === "ordered" || status === "arrived" || status === "open"
        ? "border-[#F0DFC0] bg-[#FBF1DD] text-[#986A1E]"
        : status === "refunded" || status === "cancelled" || status === "void"
          ? "border-[#EBCFC8] bg-[#F9E7E2] text-[#AD5548]"
          : "border-[#E4DDD1] bg-[#F4EFE7] text-[#776E61]";
  return (
    <Badge variant="outline" className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-semibold", style, className)}>
      {label ?? statusLabels[status] ?? status}
    </Badge>
  );
}

export function StockBadge({ stock, safetyStock, unit }: { stock: number; safetyStock: number; unit: string }) {
  if (stock <= 0) {
    return <span className="inline-flex items-center rounded-full bg-[#F9E7E2] px-2.5 py-1 text-[11px] font-semibold text-[#AD5548]">缺貨</span>;
  }
  if (stock <= safetyStock) {
    return <span className="inline-flex items-center rounded-full bg-[#FBF1DD] px-2.5 py-1 text-[11px] font-semibold text-[#986A1E]">剩 {stock} {unit}</span>;
  }
  return <span className="inline-flex items-center rounded-full bg-[#EAF4FA] px-2.5 py-1 text-[11px] font-semibold text-[#2C6044]">{stock} {unit}</span>;
}

export function EmptyState({
  title,
  description,
  action,
  icon: Icon = PackageOpen,
  compact = false,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  icon?: LucideIcon;
  compact?: boolean;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center text-center", compact ? "px-4 py-8" : "px-6 py-16")}>
      <div className="grid size-12 place-items-center rounded-2xl bg-[#F5EFE6] text-[#8B7765]">
        <Icon className="size-5" strokeWidth={1.7} />
      </div>
      <h3 className="mt-4 text-sm font-bold text-[#5C4A3A]">{title}</h3>
      {description && <p className="mt-1.5 max-w-sm text-xs leading-5 text-[#8B7765]">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Dot({ color = "#5FA0BE" }: { color?: string }) {
  return <span className="inline-block size-2 rounded-full" style={{ backgroundColor: color }} />;
}
