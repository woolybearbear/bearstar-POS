export function formatMoney(value: number | null | undefined): string {
  const amount = Number(value ?? 0);
  return `NT$ ${amount.toLocaleString("zh-TW", { maximumFractionDigits: 0 })}`;
}

export function formatNumber(value: number | null | undefined): string {
  return Number(value ?? 0).toLocaleString("zh-TW");
}

export function formatDate(value: Date | string | null | undefined): string {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("zh-TW", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function formatShortDate(value: Date | string | null | undefined): string {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("zh-TW", {
    timeZone: "Asia/Taipei",
    month: "numeric",
    day: "numeric",
  }).format(date);
}

export function formatTime(value: Date | string | null | undefined): string {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("zh-TW", {
    timeZone: "Asia/Taipei",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export function formatDateTime(value: Date | string | null | undefined): string {
  if (!value) return "—";
  return `${formatDate(value)} ${formatTime(value)}`;
}

export function taipeiDateInput(date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function shiftDateInput(date: Date, days: number): string {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return taipeiDateInput(copy);
}

export function monthStartInput(date = new Date()): string {
  const value = taipeiDateInput(date);
  return `${value.slice(0, 7)}-01`;
}

export const paymentLabels: Record<string, string> = {
  cash: "現金",
  card: "信用卡",
  linepay: "LINE Pay",
  transfer: "銀行轉帳",
  store_credit: "購物金",
};

export const paymentShortLabels: Record<string, string> = {
  cash: "現金",
  card: "信用卡",
  linepay: "LINE Pay",
  transfer: "轉帳",
  store_credit: "購物金",
};

export const statusLabels: Record<string, string> = {
  completed: "已完成",
  partially_refunded: "部分退貨",
  refunded: "已退貨",
  void: "已作廢",
  ordered: "待收貨",
  arrived: "已到貨待取",
  picked_up: "已取貨",
  draft: "草稿",
  received: "已收貨",
  cancelled: "已取消",
  open: "進行中",
  closed: "已關班",
};

export const roleLabels: Record<string, string> = {
  owner: "店長",
  manager: "值班主管",
  cashier: "收銀店員",
};

export const movementLabels: Record<string, string> = {
  initial: "初始庫存",
  sale: "銷售出庫",
  return: "退貨回補",
  purchase: "採購入庫",
  adjustment: "盤點調整",
  damage: "報損",
};

export function customerTier(totalSpent: number) {
  if (totalSpent >= 20000) return { key: "diamond", name: "鑽星會員", color: "#5B7FA6" };
  if (totalSpent >= 8000) return { key: "gold", name: "金星會員", color: "#B98226" };
  if (totalSpent >= 3000) return { key: "silver", name: "銀星會員", color: "#71808B" };
  return { key: "regular", name: "一般會員", color: "#7A6A5A" };
}

export function initials(name: string | null | undefined): string {
  return (name || "熊").slice(0, 2);
}

export async function downloadXlsx(
  filename: string,
  sheetName: string,
  headers: string[],
  rows: (string | number | null | undefined)[][],
) {
  const XLSX = await import("xlsx");
  const worksheet = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  const ref = worksheet["!ref"];
  if (ref) worksheet["!autofilter"] = { ref };
  worksheet["!cols"] = headers.map((header, columnIndex) => {
    const values = [header, ...rows.map(row => row[columnIndex])];
    const width = values.reduce<number>((widest, value) => {
      const current = Array.from(String(value ?? "")).reduce(
        (total, character) => total + (character.charCodeAt(0) > 255 ? 2 : 1),
        0,
      );
      return Math.max(widest, current);
    }, 0);
    return { wch: Math.min(36, Math.max(12, width + 2)) };
  });
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  const output = XLSX.write(workbook, { bookType: "xlsx", type: "array", compression: true });
  const blob = new Blob([output], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${filename.replace(/\.xlsx$/i, "")}.xlsx`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
