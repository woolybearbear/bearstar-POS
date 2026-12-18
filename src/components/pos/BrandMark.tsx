import { cn } from "@/lib/utils";

export function BrandMark({ size = 44, className }: { size?: number; className?: string }) {
  return (
    <img
      src="/brand/bearstar-logo-mark.png"
      width={size}
      height={size}
      alt=""
      className={cn("shrink-0 object-contain", className)}
      aria-hidden="true"
    />
  );
}

export function Wordmark({ compact = false }: { compact?: boolean }) {
  return (
    <img
      src="/brand/bearstar-logo-wordmark.png"
      alt="熊星研所｜金絲熊繁育・小寵用品・小寵零食"
      className={cn("shrink-0 object-contain", compact ? "h-12 w-[120px]" : "h-[58px] w-[144px]")}
    />
  );
}
