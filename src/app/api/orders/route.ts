import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import { rateLimit, tooManyRequests, RATE_LIMITS } from "@/lib/rate-limit";
import { priceOrder, type CatalogItem } from "@/lib/pricing";

export const dynamic = "force-dynamic";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface IncomingItem {
  id?: string;
  name: string;
  price: number;
  qty: number;
}

function serialize(o: {
  id: string;
  customerName: string;
  email: string;
  items: string;
  total: number;
  status: string;
  createdAt: Date;
}) {
  return {
    id: o.id,
    customerName: o.customerName,
    email: o.email,
    items: JSON.parse(o.items) as IncomingItem[],
    total: o.total,
    status: o.status,
    createdAt: o.createdAt.toISOString(),
  };
}

export async function GET(req: NextRequest) {
  // قراءة الطلبات = بيانات شخصية ومالية — جلسة إدارية مطلوبة (F-01)
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;
  try {
    const email = req.nextUrl.searchParams.get("email");

    const orders = await db.order.findMany({
      where: email ? { email: email.trim().toLowerCase() } : undefined,
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json(orders.map(serialize));
  } catch (err) {
    console.error("orders GET error:", err);
    return NextResponse.json({ error: "حدث خطأ داخلي، حاول لاحقاً" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const rl = rateLimit(req, "orders", RATE_LIMITS.orders.limit, RATE_LIMITS.orders.windowMs);
  if (!rl.ok) return tooManyRequests(rl.retryAfter);
  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "بيانات غير صالحة" }, { status: 400 });
    }

    const customerName = typeof body.customerName === "string" ? body.customerName.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const items = Array.isArray(body.items) ? body.items : [];

    if (customerName.length < 2) {
      return NextResponse.json({ error: "الرجاء إدخال الاسم الكامل" }, { status: 400 });
    }
    if (!EMAIL_RE.test(email)) {
      return NextResponse.json({ error: "الرجاء إدخال بريد إلكتروني صحيح" }, { status: 400 });
    }
    if (items.length === 0) {
      return NextResponse.json({ error: "سلة الطلب فارغة، أضف منتجات أولاً" }, { status: 400 });
    }

    // الأسعار والإجمالي تُحسب هنا من قاعدة البيانات؛ أي سعر أو total من المتصفح يُتجاهل
    const ids: string[] = [];
    for (const it of items as Array<Record<string, unknown>>) {
      if (typeof it?.id === "string" && !ids.includes(it.id)) ids.push(it.id);
    }
    const products = await db.product.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true, price: true },
    });
    const catalog = new Map<string, CatalogItem>(products.map((p) => [p.id, p]));
    const priced = priceOrder(items, catalog, body.coupon);
    if (!priced.ok) {
      return NextResponse.json({ error: priced.error }, { status: 400 });
    }
    const cleanItems: IncomingItem[] = priced.items;
    const total = priced.total;

    const created = await db.order.create({
      data: {
        customerName,
        email,
        items: JSON.stringify(cleanItems),
        total,
        status: "pending",
      },
    });

    return NextResponse.json(serialize(created), { status: 201 });
  } catch (err) {
    console.error("orders POST error:", err);
    return NextResponse.json({ error: "حدث خطأ داخلي، حاول لاحقاً" }, { status: 500 });
  }
}
