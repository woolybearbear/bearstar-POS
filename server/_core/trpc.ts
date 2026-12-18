import { NOT_ADMIN_ERR_MSG, UNAUTHED_ERR_MSG } from '@shared/const';
import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import type { TrpcContext } from "./context";
import { isSameOriginRequest } from "../pos/auth";
import { hasPermission, isPosOwnerUser, type PosPermission } from "../pos/permissions";

const t = initTRPC.context<TrpcContext>().create({
  transformer: superjson,
});

export const router = t.router;
export const publicProcedure = t.procedure;

const requireUser = t.middleware(async opts => {
  const { ctx, next } = opts;

  if (!ctx.user) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: UNAUTHED_ERR_MSG });
  }

  return next({
    ctx: {
      ...ctx,
      user: ctx.user,
    },
  });
});

export const protectedProcedure = t.procedure.use(requireUser);

export function posProcedure(permission: PosPermission) {
  return t.procedure.use(
    t.middleware(async ({ ctx, next, type }) => {
      if (!ctx.user) {
        throw new TRPCError({ code: "UNAUTHORIZED", message: UNAUTHED_ERR_MSG });
      }
      if (type === "mutation" && !isSameOriginRequest(ctx.req)) {
        throw new TRPCError({ code: "FORBIDDEN", message: "請從熊星研所工作台執行此操作" });
      }

      // The Manus application owner and explicitly designated POS owner retain full POS access.
      if (isPosOwnerUser(ctx.user)) return next({ ctx: { ...ctx, user: ctx.user } });

      const principal = ctx.posStaff;
      if (!principal) {
        throw new TRPCError({ code: "UNAUTHORIZED", message: "請先登入 POS 店員帳號" });
      }
      if (principal.mustChangePassword) {
        throw new TRPCError({ code: "FORBIDDEN", message: "請先變更初始密碼" });
      }
      if (!hasPermission(principal.role, permission)) {
        throw new TRPCError({ code: "FORBIDDEN", message: "目前店員角色沒有此項操作權限" });
      }
      return next({ ctx: { ...ctx, user: ctx.user, posStaff: principal } });
    })
  );
}

export const ownerProcedure = t.procedure.use(
  t.middleware(async ({ ctx, next, type }) => {
    if (!ctx.user) throw new TRPCError({ code: "UNAUTHORIZED", message: UNAUTHED_ERR_MSG });
    if (type === "mutation" && !isSameOriginRequest(ctx.req)) {
      throw new TRPCError({ code: "FORBIDDEN", message: "請從熊星研所工作台執行此操作" });
    }
    const isPosOwner = isPosOwnerUser(ctx.user);
    const isOwner = isPosOwner || ctx.posStaff?.role === "owner";
    if (!isOwner || (!isPosOwner && (ctx.posStaff?.mustChangePassword ?? false))) {
      throw new TRPCError({ code: "FORBIDDEN", message: "僅限店長管理員工登入帳號" });
    }
    return next({ ctx: { ...ctx, user: ctx.user } });
  })
);

export const adminProcedure = t.procedure.use(
  t.middleware(async opts => {
    const { ctx, next } = opts;

    if (!ctx.user || ctx.user.role !== 'admin') {
      throw new TRPCError({ code: "FORBIDDEN", message: NOT_ADMIN_ERR_MSG });
    }

    return next({
      ctx: {
        ...ctx,
        user: ctx.user,
      },
    });
  }),
);
