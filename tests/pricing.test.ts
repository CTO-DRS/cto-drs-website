import { describe, expect, it } from "vitest";
import { priceOrder, type CatalogItem } from "../src/lib/pricing";

const catalog = new Map<string, CatalogItem>([
  ["a", { id: "a", name: "A", price: 100 }],
  ["b", { id: "b", name: "B", price: 250 }],
]);

describe("priceOrder", () => {
  it("uses catalog prices and ignores client prices", () => {
    const r = priceOrder([{ id: "a", qty: 2, price: 1 } as never], catalog);
    expect(r.ok && r.items[0].price).toBe(100);
    expect(r.ok && r.total).toBe(230); // 200 + 15%
  });
  it("applies only a known coupon", () => {
    const ok = priceOrder([{ id: "b", qty: 1 }], catalog, "cto10");
    expect(ok.ok && ok.total).toBe(259); // 225 + 33.75 = 258.75
    const bad = priceOrder([{ id: "b", qty: 1 }], catalog, "FREE100");
    expect(bad.ok && bad.total).toBe(288); // 250 + 37.5
  });
  it("rejects unknown products and bad quantities", () => {
    expect(priceOrder([{ id: "zzz", qty: 1 }], catalog).ok).toBe(false);
    expect(priceOrder([{ id: "a", qty: 0 }], catalog).ok).toBe(false);
    expect(priceOrder([{ id: "a", qty: -5 }], catalog).ok).toBe(false);
    expect(priceOrder([], catalog).ok).toBe(false);
  });
  it("merges duplicate lines and caps quantity", () => {
    const r = priceOrder([{ id: "a", qty: 60 }, { id: "a", qty: 60 }], catalog);
    expect(r.ok && r.items).toEqual([{ id: "a", name: "A", price: 100, qty: 99 }]);
  });
});
