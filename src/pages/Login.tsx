import { BrandMark, Wordmark } from "@/components/pos/BrandMark";
import { Button } from "@/components/ui/button";
import { startLogin } from "@/const";
import { ArrowRight, Barcode, HeartHandshake, ShieldCheck, Sparkles } from "lucide-react";

export default function Login() {
  return (
    <div className="relative min-h-screen overflow-hidden bg-[#FBF8F2]">
      <div className="pointer-events-none absolute -right-40 -top-48 size-[560px] rounded-full bg-[#F2A8BC]/35 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-56 -left-32 size-[520px] rounded-full bg-[#DDE8DD]/60 blur-3xl" />

      <div className="relative mx-auto grid min-h-screen max-w-[1320px] items-center gap-12 px-5 py-10 lg:grid-cols-[1.05fr_0.95fr] lg:px-10">
        <div className="max-w-xl">
          <div className="flex items-center gap-3">
            <BrandMark size={54} />
            <Wordmark />
          </div>

          <div className="mt-12 inline-flex items-center gap-2 rounded-full border border-[#E8DDCB] bg-[#FFFDF8] px-3 py-1.5 text-[11px] font-semibold text-[#7A6A4D]">
            <Sparkles className="size-3.5 text-[#B98226]" />
            為倉鼠與飼主準備的門市工作台
          </div>

          <h1 className="mt-5 font-serif text-[44px] font-bold leading-[1.15] tracking-[0.01em] text-[#21352C] sm:text-[58px]">
            今天也把
            <br />
            毛孩的日常
            <span className="relative ml-2 inline-block">
              備齊了
              <svg className="absolute -bottom-2 left-0 w-full" height="10" viewBox="0 0 200 10" preserveAspectRatio="none" aria-hidden="true">
                <path d="M2 7C54 2 119 2 198 6" stroke="#F5C842" strokeWidth="4" strokeLinecap="round" fill="none" />
              </svg>
            </span>
            。
          </h1>

          <p className="mt-6 max-w-md text-[15px] leading-7 text-[#71685C]">
            從一包紙棉、一把主食，到熟客的一句「今天也一樣」，熊星研所把收銀、庫存與會員照顧放進同一個溫暖的工作台。
          </p>

          <div className="mt-8 grid max-w-lg gap-3 sm:grid-cols-3">
            {[
              { icon: Barcode, label: "掃碼結帳", note: "快速又直覺" },
              { icon: HeartHandshake, label: "熟客經營", note: "點數與回購" },
              { icon: ShieldCheck, label: "安心庫存", note: "每筆都有紀錄" },
            ].map(item => (
              <div key={item.label} className="rounded-2xl border border-[#E8DDD0] bg-[#FFFDF8]/80 p-3.5">
                <item.icon className="size-4 text-[#5FA0BE]" strokeWidth={1.8} />
                <div className="mt-2 text-xs font-bold text-[#5C4A3A]">{item.label}</div>
                <div className="mt-0.5 text-[10px] text-[#8B7765]">{item.note}</div>
              </div>
            ))}
          </div>

          <Button
            size="lg"
            onClick={() => startLogin()}
            className="mt-9 h-12 rounded-full bg-[#5FA0BE] px-7 text-sm shadow-[0_14px_30px_-18px_rgba(33,78,59,0.8)] hover:bg-[#5FA0BE]"
          >
            使用 Manus 帳號登入
            <ArrowRight className="size-4" />
          </Button>
          <p className="mt-3 text-[10px] leading-5 text-[#B0A090]">
            先以受邀的 Manus 帳號通過私人工作台，再由每位店員使用自己的 POS 帳密登入。
          </p>
        </div>

        <div className="relative hidden justify-center lg:flex">
          <div className="absolute left-10 top-4 -rotate-6 rounded-2xl border border-[#E8DDCB] bg-[#FBF1DD] px-4 py-3 text-[11px] font-semibold text-[#8C641F] shadow-sm">
            <span className="mr-1">✦</span> 今日也要好好補貨
          </div>
          <div className="w-[390px] rotate-[2.5deg] rounded-[30px] border border-[#E5D9C7] bg-[#FFFDF8] p-7 shadow-[0_40px_80px_-45px_rgba(33,78,59,0.5)]">
            <div className="flex items-center justify-between border-b border-dashed border-[#D9CDBB] pb-5">
              <div className="flex items-center gap-2.5">
                <BrandMark size={38} />
                <div>
                  <div className="font-serif text-lg font-bold tracking-[0.08em] text-[#5FA0BE]">熊星研所</div>
                  <div className="mt-0.5 text-[8px] tracking-[0.18em] text-[#9B8F7E]">SINCE 2026 · TAIPEI</div>
                </div>
              </div>
              <div className="rounded-full bg-[#EAF4FA] px-2.5 py-1 text-[9px] font-bold text-[#2C6044]">營業中</div>
            </div>

            <div className="py-5">
              <div className="text-[9px] uppercase tracking-[0.2em] text-[#B0A090]">Today's little receipt</div>
              <div className="mt-3 space-y-3 text-xs">
                {[
                  ["天然紙棉墊材 1kg", "NT$ 280"],
                  ["倉鼠綜合主食 500g", "NT$ 320"],
                  ["凍乾麵包蟲 40g", "NT$ 180"],
                ].map(([name, price]) => (
                  <div key={name} className="flex items-center justify-between gap-4">
                    <span className="text-[#5E554A]">{name}</span>
                    <span className="font-display font-semibold tabular-nums text-[#5C4A3A]">{price}</span>
                  </div>
                ))}
              </div>
              <div className="mt-5 border-t border-dashed border-[#D9CDBB] pt-4">
                <div className="flex items-end justify-between">
                  <span className="text-[10px] font-medium text-[#8B7765]">合計</span>
                  <span className="font-display text-2xl font-bold tabular-nums text-[#5FA0BE]">NT$ 780</span>
                </div>
                <div className="mt-2 flex justify-between text-[10px] text-[#B0A090]">
                  <span>會員點數 +7</span>
                  <span>現金付款</span>
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-[#5FA0BE] p-4 text-[#FFFDF8]">
              <div className="flex items-center gap-2 text-[10px] font-semibold text-[#EAF4FA]">
                <span className="size-1.5 rounded-full bg-[#8ED39B]" />
                今日門市小結
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2">
                <div>
                  <div className="font-display text-lg font-bold tabular-nums">28</div>
                  <div className="text-[8px] text-[#D8EBF5]">筆交易</div>
                </div>
                <div>
                  <div className="font-display text-lg font-bold tabular-nums">12.4k</div>
                  <div className="text-[8px] text-[#D8EBF5]">營業額</div>
                </div>
                <div>
                  <div className="font-display text-lg font-bold tabular-nums">3</div>
                  <div className="text-[8px] text-[#D8EBF5]">新會員</div>
                </div>
              </div>
            </div>

            <div className="mt-5 text-center text-[9px] leading-5 text-[#B0A090]">
              謝謝你把毛孩的日常交給熊星研所。
              <br />
              <span className="tracking-[0.24em]">🐹 ✦ 🐹</span>
            </div>
          </div>
          <div className="absolute -bottom-2 right-4 rotate-[5deg] rounded-xl border border-[#E5D9C7] bg-[#F8E5DF] px-3 py-2 text-[10px] font-semibold text-[#A85B4C] shadow-sm">
            已為你留一包紙棉 ♡
          </div>
        </div>
      </div>
    </div>
  );
}
