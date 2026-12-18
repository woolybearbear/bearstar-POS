import type { CreateExpressContextOptions } from "@trpc/server/adapters/express";
import type { User } from "../../drizzle/schema";
import { resolveStaffSessionFromRequest, type StaffPrincipal } from "../pos/auth";
import { sdk } from "./sdk";

export type TrpcContext = {
  req: CreateExpressContextOptions["req"];
  res: CreateExpressContextOptions["res"];
  user: User | null;
  posStaff: StaffPrincipal | null;
};

export async function createContext(
  opts: CreateExpressContextOptions
): Promise<TrpcContext> {
  let user: User | null = null;
  let posStaff: StaffPrincipal | null = null;

  try {
    user = await sdk.authenticateRequest(opts.req);
  } catch (error) {
    // Authentication is optional for public procedures.
    user = null;
  }

  if (user) {
    try {
      posStaff = await resolveStaffSessionFromRequest(opts.req, user.openId);
    } catch {
      // Fail closed for POS sessions if the credential/session store is unavailable.
      posStaff = null;
    }
  }

  return {
    req: opts.req,
    res: opts.res,
    user,
    posStaff,
  };
}
