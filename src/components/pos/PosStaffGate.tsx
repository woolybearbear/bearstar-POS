import { useState, type FormEvent, type ReactNode } from "react";
import { Loader2, LockKeyhole, LogIn, ShieldCheck } from "lucide-react";
import { BrandMark, Wordmark } from "@/components/pos/BrandMark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { trpc } from "@/lib/trpc";

export function PosStaffGate({ children }: { children: ReactNode }) {
  const utils = trpc.useUtils();
  const identity = trpc.pos.auth.me.useQuery(undefined, { retry: false });
  const login = trpc.pos.auth.login.useMutation({
    onSuccess: async () => {
      setPassword("");
      await utils.pos.auth.me.invalidate();
    },
  });
  const changePassword = trpc.pos.auth.changePassword.useMutation({
    onSuccess: async () => {
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      await utils.pos.auth.me.invalidate();
    },
  });

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  if (identity.isLoading) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#FBF8F2]">
        <div className="flex items-center gap-2 text-sm text-[#7A6A5A]">
          <Loader2 className="size-4 animate-spin" />正在確認 POS 登入狀態…
        </div>
      </div>
    );
  }

  if (identity.data && !identity.data.mustChangePassword) return <>{children}</>;

  const isFirstPassword = identity.data?.mustChangePassword === true;
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isFirstPassword) {
      if (newPassword !== confirmPassword) return;
      changePassword.mutate({
        currentPassword: currentPassword || undefined,
        newPassword,
      });
      return;
    }
    login.mutate({ username: username.trim(), password });
  };

  const errorMessage = isFirstPassword
    ? changePassword.error?.message
    : login.error?.message || identity.error?.message;
  const busy = isFirstPassword ? changePassword.isPending : login.isPending;
  const passwordMismatch = newPassword.length > 0 && confirmPassword.length > 0 && newPassword !== confirmPassword;

  return (
    <main className="relative grid min-h-screen place-items-center overflow-hidden bg-[#FBF8F2] px-4 py-10">
      <div className="pointer-events-none absolute -right-36 -top-40 size-[440px] rounded-full bg-[#DDECF3]/70 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-48 -left-40 size-[480px] rounded-full bg-[#F2A8BC]/20 blur-3xl" />
      <section className="relative w-full max-w-[440px] rounded-[28px] border border-[#E8DDD0] bg-[#FFFDF8]/95 p-6 shadow-[0_28px_80px_-45px_rgba(72,83,75,0.45)] sm:p-9">
        <div className="flex items-center gap-3">
          <BrandMark size={48} />
          <Wordmark />
        </div>

        <div className="mt-8 flex size-11 items-center justify-center rounded-2xl bg-[#EAF4FA] text-[#5FA0BE]">
          {isFirstPassword ? <LockKeyhole className="size-5" /> : <LogIn className="size-5" />}
        </div>
        <h1 className="mt-4 text-2xl font-bold tracking-wide text-[#4E4135]">
          {isFirstPassword ? "設定你的新密碼" : "店員登入"}
        </h1>
        <p className="mt-2 text-sm leading-6 text-[#867665]">
          {isFirstPassword
            ? `您好，${identity.data?.name}。首次登入或密碼重設後，請先設定新的個人密碼。`
            : "請先透過私人工作台驗證，再使用店長提供的 POS 店員帳號登入。"}
        </p>

        <form className="mt-7 space-y-4" onSubmit={onSubmit}>
          {isFirstPassword ? (
            <>
              {!identity.data?.mustChangePassword && (
                <div className="space-y-1.5">
                  <Label htmlFor="pos-current-password">目前密碼</Label>
                  <Input
                    id="pos-current-password"
                    type="password"
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={event => setCurrentPassword(event.target.value)}
                    required
                  />
                </div>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="pos-new-password">新密碼</Label>
                <Input
                  id="pos-new-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={12}
                  maxLength={128}
                  value={newPassword}
                  onChange={event => setNewPassword(event.target.value)}
                  required
                />
                <p className="text-[11px] text-[#9B8F7E]">請使用 12–128 個字元，並避免與他人共用。</p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pos-confirm-password">再次輸入新密碼</Label>
                <Input
                  id="pos-confirm-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={12}
                  maxLength={128}
                  value={confirmPassword}
                  onChange={event => setConfirmPassword(event.target.value)}
                  required
                />
                {passwordMismatch && <p className="text-xs text-[#B64E45]">兩次輸入的密碼不一致。</p>}
              </div>
            </>
          ) : (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="pos-username">登入名稱</Label>
                <Input
                  id="pos-username"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={username}
                  onChange={event => setUsername(event.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pos-password">密碼</Label>
                <Input
                  id="pos-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={event => setPassword(event.target.value)}
                  required
                />
              </div>
            </>
          )}

          {errorMessage && (
            <div role="alert" className="rounded-xl border border-[#F0D0CB] bg-[#FFF3F0] px-3 py-2 text-sm text-[#A9443D]">
              {errorMessage}
            </div>
          )}
          <Button
            type="submit"
            className="h-11 w-full rounded-full bg-[#5FA0BE] text-sm font-semibold text-white hover:bg-[#4C8EAA]"
            disabled={busy || (isFirstPassword && (newPassword.length < 12 || newPassword !== confirmPassword))}
          >
            {busy ? <Loader2 className="size-4 animate-spin" /> : isFirstPassword ? <ShieldCheck className="size-4" /> : <LogIn className="size-4" />}
            {busy ? "請稍候…" : isFirstPassword ? "更新密碼並進入 POS" : "登入 POS"}
          </Button>
        </form>

        <div className="mt-6 border-t border-dashed border-[#E8DDD0] pt-4 text-center text-[11px] leading-5 text-[#A39584]">
          POS 帳密不會取代私人工作台登入；若沒有店員帳號，請聯絡店長設定。
        </div>
      </section>
    </main>
  );
}
