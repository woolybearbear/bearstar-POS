import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "../../../server/routers";

export type RouterOutputs = inferRouterOutputs<AppRouter>;
export type ProductRow = RouterOutputs["pos"]["products"]["list"][number];
export type CategoryRow = RouterOutputs["pos"]["categories"]["list"][number];
export type CustomerRow = RouterOutputs["pos"]["customers"]["list"][number];
export type StaffRow = RouterOutputs["pos"]["staff"]["list"][number];
export type SaleRow = RouterOutputs["pos"]["sales"]["list"][number];
export type SaleDetail = NonNullable<RouterOutputs["pos"]["sales"]["get"]>;
export type SupplierRow = RouterOutputs["pos"]["suppliers"]["list"][number];
export type PurchaseRow = RouterOutputs["pos"]["purchases"]["list"][number];
export type PreorderRow = RouterOutputs["pos"]["preorders"]["list"]["rows"][number];
export type ShiftRow = RouterOutputs["pos"]["shifts"]["list"][number];
export type CurrentShift = NonNullable<RouterOutputs["pos"]["shifts"]["current"]>;
export type MovementRow = RouterOutputs["pos"]["inventory"]["movements"][number];
export type ReportData = RouterOutputs["pos"]["reports"]["get"];
export type SettingsRow = RouterOutputs["pos"]["settings"]["get"];
