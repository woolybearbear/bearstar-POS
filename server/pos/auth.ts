import { and, eq, gt, isNull } from "drizzle-orm";
import type { Request, CookieOptions } from "express";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import {
  staff,
  staffCredentials,
  staffSessions,
  type Staff,
} from "../../drizzle/schema";
import { getDb } from "../db";

export const POS_SESSION_COOKIE = "bearstar_pos_session";
export const POS_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const SCRYPT_N = 32_768;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEY_LENGTH = 64;
const SCRYPT_MAXMEM = 64 * 1024 * 1024;
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;

export type StaffPrincipal = {
  sessionId: number;
  staffId: number;
  manusOpenId: string;
  name: string;
  role: Staff["role"];
  username: string;
  mustChangePassword: boolean;
};

function dbOrThrow() {
  return getDb().then(db => {
    if (!db) throw new Error("資料庫目前無法使用");
    return db;
  });
}

function deriveKey(password: string, salt: Buffer, n = SCRYPT_N) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(
      password,
      salt,
      SCRYPT_KEY_LENGTH,
      { N: n, r: SCRYPT_R, p: SCRYPT_P, maxmem: SCRYPT_MAXMEM },
      (error, key) => (error ? reject(error) : resolve(key as Buffer))
    );
  });
}

export function normalizeUsername(value: string) {
  const username = value.trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(username)) {
    throw new Error("登入名稱需為 3–32 個字元，只能使用英文字母、數字、點、底線或連字號");
  }
  return username;
}

export function validateNewPassword(password: string) {
  if (password.length < 12 || password.length > 128) {
    throw new Error("密碼長度需為 12–128 個字元");
  }
}

export async function hashPassword(password: string) {
  validateNewPassword(password);
  const salt = randomBytes(16);
  const key = await deriveKey(password, salt);
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString("hex")}$${key.toString("hex")}`;
}

export async function verifyPassword(password: string, encoded: string) {
  const [algorithm, nText, rText, pText, saltText, keyText] = encoded.split("$");
  if (algorithm !== "scrypt" || nText !== String(SCRYPT_N) || rText !== String(SCRYPT_R) || pText !== String(SCRYPT_P)) {
    return false;
  }
  if (!/^[a-f0-9]{32}$/.test(saltText ?? "") || !/^[a-f0-9]{128}$/.test(keyText ?? "")) {
    return false;
  }
  const salt = Buffer.from(saltText, "hex");
  const expected = Buffer.from(keyText, "hex");
  const actual = await deriveKey(password, salt);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function tokenDigest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

async function issueSession(staffId: number, manusOpenId: string) {
  const db = await dbOrThrow();
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + POS_SESSION_TTL_MS);
  await db.insert(staffSessions).values({ staffId, manusOpenId, tokenHash: tokenDigest(token), expiresAt });
  return token;
}

export async function resolveStaffSession(token: string, manusOpenId: string): Promise<StaffPrincipal | null> {
  if (!token || token.length > 128) return null;
  const db = await dbOrThrow();
  const [row] = await db
    .select({
      sessionId: staffSessions.id,
      staffId: staff.id,
      manusOpenId: staffSessions.manusOpenId,
      name: staff.name,
      role: staff.role,
      active: staff.active,
      username: staffCredentials.username,
      mustChangePassword: staffCredentials.mustChangePassword,
    })
    .from(staffSessions)
    .innerJoin(staff, eq(staffSessions.staffId, staff.id))
    .innerJoin(staffCredentials, eq(staffCredentials.staffId, staff.id))
    .where(
      and(
        eq(staffSessions.tokenHash, tokenDigest(token)),
        eq(staffSessions.manusOpenId, manusOpenId),
        isNull(staffSessions.revokedAt),
        gt(staffSessions.expiresAt, new Date()),
        eq(staff.active, true)
      )
    )
    .limit(1);
  if (!row?.active) return null;
  return {
    sessionId: row.sessionId,
    staffId: row.staffId,
    manusOpenId: row.manusOpenId,
    name: row.name,
    role: row.role,
    username: row.username,
    mustChangePassword: row.mustChangePassword,
  };
}

export async function resolveStaffSessionFromRequest(req: Request, manusOpenId: string) {
  const cookieHeader = req.headers.cookie ?? "";
  const token = cookieHeader
    .split(";")
    .map(part => part.trim())
    .find(part => part.startsWith(`${POS_SESSION_COOKIE}=`))
    ?.slice(POS_SESSION_COOKIE.length + 1);
  if (!token) return null;
  try {
    return await resolveStaffSession(decodeURIComponent(token), manusOpenId);
  } catch {
    return null;
  }
}

export function getPosSessionCookieOptions(req: Request): CookieOptions {
  const origin = req.headers.origin;
  const originIsHttps = typeof origin === "string" && origin.startsWith("https://");
  const forwardedProto = String(req.headers["x-forwarded-proto"] ?? "").split(",")[0].trim();
  const secure = originIsHttps || forwardedProto === "https";
  return {
    httpOnly: true,
    secure,
    sameSite: secure ? "none" : "lax",
    path: "/",
    maxAge: POS_SESSION_TTL_MS,
  };
}

export function isSameOriginRequest(req: Request) {
  const origin = req.headers.origin;
  const forwardedHost = String(req.headers["x-forwarded-host"] ?? "").split(",")[0].trim();
  const host = forwardedHost || req.headers.host;
  if (!origin || !host) return false;
  try {
    const parsed = new URL(origin);
    return (parsed.protocol === "https:" || parsed.protocol === "http:") && parsed.host.toLowerCase() === host.toLowerCase();
  } catch {
    return false;
  }
}

export async function authenticateStaff(usernameInput: string, password: string, manusOpenId: string) {
  const username = normalizeUsername(usernameInput);
  const db = await dbOrThrow();
  const [record] = await db
    .select({
      credentialId: staffCredentials.id,
      staffId: staff.id,
      name: staff.name,
      role: staff.role,
      active: staff.active,
      passwordHash: staffCredentials.passwordHash,
      failedAttempts: staffCredentials.failedAttempts,
      lockedUntil: staffCredentials.lockedUntil,
      mustChangePassword: staffCredentials.mustChangePassword,
    })
    .from(staffCredentials)
    .innerJoin(staff, eq(staffCredentials.staffId, staff.id))
    .where(eq(staffCredentials.username, username))
    .limit(1);

  if (!record) {
    // Keep the unknown-account path close to a real password check without revealing usernames.
    const dummyHash = await hashPassword("dummy-password-not-used");
    await verifyPassword(password, dummyHash);
    throw new Error("帳號或密碼錯誤");
  }

  const now = new Date();
  if (record.lockedUntil && record.lockedUntil > now) {
    await verifyPassword(password, record.passwordHash);
    throw new Error("帳號或密碼錯誤");
  }

  const validPassword = await verifyPassword(password, record.passwordHash);
  if (!validPassword || !record.active) {
    const failedAttempts = record.failedAttempts + 1;
    await db
      .update(staffCredentials)
      .set({
        failedAttempts,
        lockedUntil: failedAttempts >= MAX_FAILED_ATTEMPTS ? new Date(Date.now() + LOCKOUT_MS) : null,
      })
      .where(eq(staffCredentials.id, record.credentialId));
    throw new Error("帳號或密碼錯誤");
  }

  await db
    .update(staffCredentials)
    .set({ failedAttempts: 0, lockedUntil: null })
    .where(eq(staffCredentials.id, record.credentialId));
  const token = await issueSession(record.staffId, manusOpenId);
  const [session] = await db
      .select({ sessionId: staffSessions.id })
    .from(staffSessions)
    .where(eq(staffSessions.tokenHash, tokenDigest(token)))
    .limit(1);
  return {
    token,
    principal: {
      sessionId: session?.sessionId ?? 0,
      staffId: record.staffId,
      manusOpenId,
      name: record.name,
      role: record.role,
      username,
      mustChangePassword: record.mustChangePassword,
    } satisfies StaffPrincipal,
  };
}

export async function listStaffAccounts() {
  const db = await dbOrThrow();
  const rows = await db
    .select({
      staffId: staff.id,
      name: staff.name,
      role: staff.role,
      active: staff.active,
      username: staffCredentials.username,
      mustChangePassword: staffCredentials.mustChangePassword,
      credentialId: staffCredentials.id,
    })
    .from(staff)
    .leftJoin(staffCredentials, eq(staffCredentials.staffId, staff.id))
    .orderBy(staff.id);
  return rows.map(row => ({
    staffId: row.staffId,
    name: row.name,
    role: row.role,
    active: row.active,
    username: row.username,
    mustChangePassword: row.mustChangePassword,
    hasLogin: row.credentialId !== null,
  }));
}

export async function setStaffLogin(staffId: number, usernameInput: string, temporaryPassword: string) {
  const username = normalizeUsername(usernameInput);
  const passwordHash = await hashPassword(temporaryPassword);
  const db = await dbOrThrow();
  const [target] = await db.select({ id: staff.id, active: staff.active }).from(staff).where(eq(staff.id, staffId)).limit(1);
  if (!target || !target.active) throw new Error("只能為啟用中的員工設定登入帳號");

  const [existing] = await db.select({ id: staffCredentials.id }).from(staffCredentials).where(eq(staffCredentials.staffId, staffId)).limit(1);
  if (existing) {
    await db
      .update(staffCredentials)
      .set({ username, passwordHash, mustChangePassword: true, failedAttempts: 0, lockedUntil: null })
      .where(eq(staffCredentials.staffId, staffId));
  } else {
    await db.insert(staffCredentials).values({ staffId, username, passwordHash, mustChangePassword: true });
  }
  await revokeStaffSessions(staffId);
  return { staffId, username, mustChangePassword: true };
}

export async function changeOwnPassword(
  principal: StaffPrincipal,
  currentPassword: string | undefined,
  newPassword: string
) {
  validateNewPassword(newPassword);
  const db = await dbOrThrow();
  const [credential] = await db.select().from(staffCredentials).where(eq(staffCredentials.staffId, principal.staffId)).limit(1);
  if (!credential) throw new Error("找不到登入帳號，請聯絡店長");
  if (!principal.mustChangePassword && (!currentPassword || !(await verifyPassword(currentPassword, credential.passwordHash)))) {
    throw new Error("目前密碼不正確");
  }
  const passwordHash = await hashPassword(newPassword);
  await db
    .update(staffCredentials)
    .set({ passwordHash, mustChangePassword: false, failedAttempts: 0, lockedUntil: null })
    .where(eq(staffCredentials.staffId, principal.staffId));
  await revokeStaffSessions(principal.staffId);
  const token = await issueSession(principal.staffId, principal.manusOpenId);
  const updatedPrincipal = await resolveStaffSession(token, principal.manusOpenId);
  if (!updatedPrincipal) throw new Error("密碼已更新，請重新登入");
  return { token, principal: updatedPrincipal };
}

export async function revokeStaffSession(sessionId: number) {
  const db = await dbOrThrow();
  await db
    .update(staffSessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(staffSessions.id, sessionId), isNull(staffSessions.revokedAt)));
}

export async function revokeStaffSessions(staffId: number) {
  const db = await dbOrThrow();
  await db
    .update(staffSessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(staffSessions.staffId, staffId), isNull(staffSessions.revokedAt)));
}
