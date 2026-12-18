/**
 * تسعير الطلبات على الخادم — لا يُوثق بأي سعر أو إجمالي يرسله المتصفح.
 * Server-side order pricing: prices come from the catalog, never from the client.
 */
export const VAT_RATE = 0.15;
export const COUPONS: Record<string, number> = { CTO10: 0.1 };

export interface CatalogItem {
  id: string;
  name: string;
  price: number; // whole SAR, as stored in Product.price
}

export interface RequestedLine {
  id?: unknown;
  qty?: unknown;
}

export interface PricedLine {
  id: string;
  name: string;
  price: number;
  qty: number;
}

export type PricingResult =
  | { ok: true; items: PricedLine[]; subtotal: number; discount: number; vat: number; total: number }
  | { ok: false; error: string };

const MAX_QTY = 99;

export function priceOrder(
  lines: RequestedLine[],
  catalog: Map<string, CatalogItem>,
  coupon?: unknown,
): PricingResult {
  if (!Array.isArray(lines) || lines.length === 0) return { ok: false, error: "سلة الطلب فارغة، أضف منتجات أولاً" };
  if (lines.length > 100) return { ok: false, error: "عدد المنتجات كبير جداً" };

  const merged = new Map<string, number>();
  for (const l of lines) {
    if (typeof l?.id !== "string" || !catalog.has(l.id)) return { ok: false, error: "منتج غير متوفر في المتجر" };
    const q = Math.floor(Number(l.qty));
    if (!Number.isFinite(q) || q < 1) return { ok: false, error: "كمية غير صحيحة" };
    merged.set(l.id, Math.min(MAX_QTY, (merged.get(l.id) ?? 0) + q));
  }

  const items: PricedLine[] = [...merged].map(([id, qty]) => {
    const p = catalog.get(id)!;
    return { id, name: p.name, price: p.price, qty };
  });

  // work in halalas (integers) to avoid float drift
  const subtotalH = items.reduce((s, it) => s + it.price * 100 * it.qty, 0);
  const code = typeof coupon === "string" ? coupon.trim().toUpperCase() : "";
  const rate = code && COUPONS[code] !== undefined ? COUPONS[code] : 0;
  const discountH = Math.round(subtotalH * rate);
  const vatH = Math.round((subtotalH - discountH) * VAT_RATE);
  const totalH = subtotalH - discountH + vatH;

  return {
    ok: true,
    items,
    subtotal: subtotalH / 100,
    discount: discountH / 100,
    vat: vatH / 100,
    total: Math.round(totalH / 100),
  };
}
