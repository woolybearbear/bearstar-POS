# POS 店員登入：migration 與隔離測試 seed

## Migration

`drizzle/0008_pos_staff_auth.sql` 新增 `staffCredentials` 與 `staffSessions`；`drizzle/0009_bind_staff_sessions_to_manus.sql` 將 POS session 綁定目前登入的 Manus `openId`。兩者只新增資料表／欄位，不更新既有銷售、商品或員工資料。

熊星研所專案的開發與正式環境共用 MySQL。**不要在該共用資料庫執行 migration 或 seed 作為登入測試。** 先準備獨立的本機或隔離測試資料庫，確認 `DATABASE_URL` 指向該資料庫後，再於該環境執行 `pnpm db:migrate`。

## 建立測試店員帳號

`pnpm seed:pos-auth` 是手動命令，不會由網站啟動流程呼叫。它只允許 localhost/loopback 主機，或名稱明確含 `test`、`testing`、`local` 的資料庫，並要求下列確認旗標。腳本不輸出、保存或提交密碼；三組初始密碼均來自環境變數，寫入資料庫前使用 scrypt 雜湊，所有帳號皆標記為首次登入必須變更密碼。

登入名稱固定為：

- 店長：`pos.test.owner`
- 主管：`pos.test.manager`
- 收銀員：`pos.test.cashier`

請在隔離測試資料庫環境中，從密碼管理器產生三組不同的隨機密碼（每組 12–128 字元），以環境變數提供後執行：

```sh
export POS_TEST_SEED_CONFIRM=I_HAVE_AN_ISOLATED_TEST_DATABASE
read -rsp '店長測試暫時密碼：' POS_TEST_OWNER_PASSWORD; echo
read -rsp '主管測試暫時密碼：' POS_TEST_MANAGER_PASSWORD; echo
read -rsp '收銀員測試暫時密碼：' POS_TEST_CASHIER_PASSWORD; echo
export POS_TEST_OWNER_PASSWORD POS_TEST_MANAGER_PASSWORD POS_TEST_CASHIER_PASSWORD
pnpm seed:pos-auth
```

腳本只會在員工資料表為空時建立三名測試店員；若找到完全相符的內建示範員工，則只為其補上登入憑證；若發現其他員工、部分憑證或不相符帳號，會停止而不覆寫現有資料。若三個測試憑證已存在且仍要求改密碼，再次執行只回報已存在，不會重設密碼。

本次實作只新增程式、文件與 migration；沒有連線執行 migration，也沒有寫入測試帳號或共用資料庫。
