import { describe, expect, it } from "vitest";
import { hashPassword, normalizeUsername, validateNewPassword, verifyPassword } from "./auth";

describe("POS staff credential helpers", () => {
  it("normalizes usernames and rejects invalid syntax", () => {
    expect(normalizeUsername(" Cashier.Team-1 ")).toBe("cashier.team-1");
    expect(() => normalizeUsername("ab")).toThrow("登入名稱");
    expect(() => normalizeUsername("owner name")).toThrow("登入名稱");
  });

  it("requires 12–128 characters for new passwords", () => {
    expect(() => validateNewPassword("short-pass")).toThrow("12–128");
    expect(() => validateNewPassword("x".repeat(129))).toThrow("12–128");
    expect(() => validateNewPassword("correct horse battery staple")).not.toThrow();
  });

  it("stores a salted slow hash and verifies only the matching password", async () => {
    const password = "one-time-test-password-48";
    const encoded = await hashPassword(password);
    expect(encoded.startsWith("scrypt$32768$8$1$")).toBe(true);
    expect(encoded).not.toContain(password);
    expect(await verifyPassword(password, encoded)).toBe(true);
    expect(await verifyPassword("different-password", encoded)).toBe(false);
  });

  it("rejects malformed encoded hashes", async () => {
    expect(await verifyPassword("irrelevant", "plain-text" )).toBe(false);
    expect(await verifyPassword("irrelevant", "scrypt$1$1$1$bad$bad")).toBe(false);
  });
});
