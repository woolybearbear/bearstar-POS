import { pathToFileURL } from "node:url";
import { asc, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import { staff, staffCredentials, type Staff } from "../../drizzle/schema";
import { hashPassword, normalizeUsername, validateNewPassword } from "./auth";

const CONFIRMATION = "I_HAVE_AN_ISOLATED_TEST_DATABASE";
const testAccounts = [
  { name: "小熊店長", role: "owner", username: "pos.test.owner", passwordEnv: "POS_TEST_OWNER_PASSWORD" },
  { name: "星醬", role: "manager", username: "pos.test.manager", passwordEnv: "POS_TEST_MANAGER_PASSWORD" },
  { name: "毛球", role: "cashier", username: "pos.test.cashier", passwordEnv: "POS_TEST_CASHIER_PASSWORD" },
] as const satisfies ReadonlyArray<{
  name: string;
  role: Staff["role"];
  username: string;
  passwordEnv: string;
}>;

function assertIsolatedDatabase(databaseUrl: string) {
  if (process.env.POS_TEST_SEED_CONFIRM !== CONFIRMATION) {
    throw new Error(`此 seed 僅供隔離測試資料庫。若已確認，請設定 POS_TEST_SEED_CONFIRM=${CONFIRMATION}`);
  }
  const parsed = new URL(databaseUrl);
  const host = parsed.hostname.toLowerCase();
  const databaseName = decodeURIComponent(parsed.pathname.replace(/^\//, "")).toLowerCase();
  const localHost = host === "localhost" || host === "127.0.0.1" || host === "::1";
  const testDatabaseName = /(^|[_-])(test|testing|local)([_-]|$)/.test(databaseName);
  if (!localHost && !testDatabaseName) {
    throw new Error("資料庫主機／名稱未明確標示為 local 或 test；為避免寫入共用或正式資料庫，seed 已中止。");
  }
}

async function runSeed() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error("請設定 DATABASE_URL 指向隔離測試資料庫。");
  assertIsolatedDatabase(databaseUrl);

  const credentials = testAccounts.map(account => {
    const password = process.env[account.passwordEnv];
    if (!password) throw new Error(`請設定 ${account.passwordEnv}（12–128 字元；勿寫入程式碼或提交 Git）。`);
    validateNewPassword(password);
    return {
      ...account,
      username: normalizeUsername(account.username),
      password,
    };
  });
  const passwordHashes = await Promise.all(credentials.map(account => hashPassword(account.password)));

  const pool = mysql.createPool({ uri: databaseUrl, connectionLimit: 1, maxIdle: 0, idleTimeout: 1_000 });
  const db = drizzle(pool);
  try {
    const existingStaff = await db.select().from(staff).orderBy(asc(staff.id));
    const allExistingCredentials = await db.select().from(staffCredentials);
    const expectedNames = new Set<string>(testAccounts.map(account => account.name));
    if (
      existingStaff.length > 0 &&
      (existingStaff.length !== testAccounts.length || existingStaff.some(row => !expectedNames.has(row.name)) ||
        testAccounts.some(account => !existingStaff.some(row => row.name === account.name && row.role === account.role)))
    ) {
      throw new Error("staff 表含有非本 seed 的員工資料；為保護現有資料，seed 不會新增、修改或刪除任何員工。");
    }

    if (existingStaff.length === testAccounts.length) {
      const staffIds = existingStaff.map(row => row.id);
      const existingCredentials = await db.select().from(staffCredentials).where(inArray(staffCredentials.staffId, staffIds));
      if (existingCredentials.length === 0 && allExistingCredentials.length > 0) {
        throw new Error("staffCredentials 有未關聯的憑證資料；為保護登入資料，seed 已中止。");
      }
      if (existingCredentials.length > 0) {
        const alreadySeeded = existingCredentials.length === testAccounts.length && allExistingCredentials.length === testAccounts.length &&
          testAccounts.every(account => {
            const staffRow = existingStaff.find(row => row.name === account.name && row.role === account.role);
            return !!staffRow && existingCredentials.some(row =>
              row.staffId === staffRow.id && row.username === account.username && row.mustChangePassword
            );
          });
        if (alreadySeeded) {
          console.info("POS 測試店員帳號已存在且仍要求首次改密碼；未變更任何資料。");
          return;
        }
        throw new Error("測試員工已有部分或不相符的登入憑證；為避免覆寫密碼，seed 已中止。");
      }
    }
    if (existingStaff.length === 0 && allExistingCredentials.length > 0) {
      throw new Error("staffCredentials 有未關聯的憑證資料；為保護登入資料，seed 已中止。");
    }

    await db.transaction(async tx => {
      if (existingStaff.length === 0) {
        await tx.insert(staff).values(testAccounts.map(account => ({
          name: account.name,
          role: account.role,
          active: true,
          color: account.role === "owner" ? "#214E3B" : account.role === "manager" ? "#B98226" : "#C96B5A",
        })));
      }
      const seededStaff = await tx.select().from(staff).where(inArray(staff.name, [...expectedNames])).orderBy(asc(staff.id));
      if (seededStaff.length !== testAccounts.length) throw new Error("測試店員資料不完整，已取消 seed。");

      const credentialRows = testAccounts.map(account => {
        const staffRow = seededStaff.find(row => row.name === account.name && row.role === account.role);
        if (!staffRow) throw new Error(`找不到預期的測試店員：${account.name}`);
        return {
          staffId: staffRow.id,
          username: account.username,
          passwordHash: passwordHashes[testAccounts.indexOf(account)],
          mustChangePassword: true,
        };
      });
      await tx.insert(staffCredentials).values(credentialRows);
    });

    console.info("已建立 3 個 POS 測試店員登入帳號；每個帳號首次登入都必須設定新密碼。密碼未輸出至終端或寫入檔案。");
    for (const account of testAccounts) console.info(`${account.role}: ${account.username}`);
  } finally {
    await pool.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runSeed().catch(error => {
    console.error(error instanceof Error ? error.message : "POS 測試店員 seed 失敗。");
    process.exitCode = 1;
  });
}
