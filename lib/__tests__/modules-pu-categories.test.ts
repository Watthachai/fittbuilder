import { describe, expect, it } from "vitest";
import { ASSET_CATEGORIES, assetCategoryErrors, deleteAssetCategory, depreciationFor, monthlyDepreciation, registerAsset, saveAssetCategory } from "../../demo/modules/pu/data";

/**
 * Asset categories the business keeps itself, as the source product's
 * "ตั้งค่าหมวดหมู่สินทรัพย์": a name, whether it depreciates, its useful life and
 * the three accounts. An asset keeps the life it was registered with, so
 * changing a category never rewrites depreciation already worked out.
 */

const IT = "คอมพิวเตอร์และอุปกรณ์ไอที";

describe("asset categories", () => {
  it("can be added — land does not depreciate", () => {
    saveAssetCategory({ name: "ที่ดิน", nameEn: "Land", depreciate: false, lifeYears: 0, assetAccount: "12100", expenseAccount: "", accumulatedAccount: "" });
    const land = registerAsset({ name: "ที่ดินโกดังบางนา", category: "ที่ดิน", acquired: "2026-10-01", cost: 2_000_000, salvage: 0, source: "" });
    expect(depreciationFor(land, "2026-10")).toBe(0);
    expect(monthlyDepreciation(land)).toBe(0);
  });

  it("change only what is registered after the change", () => {
    // 36,000 − 0 over 3 years = 1,000 a month
    const before = registerAsset({ name: "โน้ตบุ๊กก่อนแก้หมวด", category: IT, acquired: "2026-10-01", cost: 36_000, salvage: 0, source: "" });
    const it = ASSET_CATEGORIES.find((c) => c.name === IT)!;
    saveAssetCategory({ ...it, lifeYears: 5 }, IT);
    // 60,000 over 5 years = 1,000 a month; the earlier one stays on 3 years
    const after = registerAsset({ name: "โน้ตบุ๊กหลังแก้หมวด", category: IT, acquired: "2026-10-01", cost: 60_000, salvage: 0, source: "" });
    expect(monthlyDepreciation(before)).toBe(1000);
    expect(before.lifeYears).toBe(3);
    expect(after.lifeYears).toBe(5);
    expect(monthlyDepreciation(after)).toBe(1000);
  });

  it("refuse a missing or repeated name and a depreciating category without a life", () => {
    expect(assetCategoryErrors({ name: " ", nameEn: "", depreciate: true, lifeYears: 5, assetAccount: "", expenseAccount: "", accumulatedAccount: "" }).name).toBe("ใส่ชื่อหมวดหมู่");
    expect(assetCategoryErrors({ name: "ยานพาหนะ", nameEn: "", depreciate: true, lifeYears: 5, assetAccount: "", expenseAccount: "", accumulatedAccount: "" }).name).toBe("มีหมวดหมู่ชื่อนี้แล้ว");
    expect(assetCategoryErrors({ name: "เครื่องจักร", nameEn: "", depreciate: true, lifeYears: 0, assetAccount: "", expenseAccount: "", accumulatedAccount: "" }).lifeYears).toBe("อายุการใช้งาน 1–100 ปี เป็นจำนวนเต็ม");
  });

  it("can be removed only when no asset uses it", () => {
    expect(() => deleteAssetCategory(IT)).toThrow("หมวดหมู่นี้มีสินทรัพย์อยู่ ลบไม่ได้");
    saveAssetCategory({ name: "เครื่องมือช่าง", nameEn: "Tools", depreciate: true, lifeYears: 5, assetAccount: "", expenseAccount: "", accumulatedAccount: "" });
    deleteAssetCategory("เครื่องมือช่าง");
    expect(ASSET_CATEGORIES.some((c) => c.name === "เครื่องมือช่าง")).toBe(false);
  });
});
