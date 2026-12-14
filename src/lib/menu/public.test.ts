// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockCafeMaybeSingle = vi.fn();
const mockCategoriesOrder2 = vi.fn();
const mockItemsOrder2 = vi.fn();
const mockTableMaybeSingle = vi.fn();

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      if (table === "cafe") {
        return {
          select: () => ({
            limit: () => ({ maybeSingle: mockCafeMaybeSingle }),
          }),
        };
      }
      if (table === "categories") {
        return {
          select: () => ({
            order: () => ({ order: mockCategoriesOrder2 }),
          }),
        };
      }
      if (table === "menu_items") {
        return {
          select: () => ({
            order: () => ({ order: mockItemsOrder2 }),
          }),
        };
      }
      if (table === "tables") {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({ maybeSingle: mockTableMaybeSingle }),
            }),
          }),
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    },
  }),
}));

import { loadPublicMenuData, parseTableNumberParam } from "./public";

describe("parseTableNumberParam", () => {
  it("accepts positive integers up to 999 and rejects invalid inputs", () => {
    expect(parseTableNumberParam("1")).toBe(1);
    expect(parseTableNumberParam("20")).toBe(20);
    expect(parseTableNumberParam("0")).toBeNull();
    expect(parseTableNumberParam("-5")).toBeNull();
    expect(parseTableNumberParam("1.5")).toBeNull();
    expect(parseTableNumberParam("abc")).toBeNull();
  });
});

describe("loadPublicMenuData", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCafeMaybeSingle.mockResolvedValue({
      data: { name: "Test Cafe", address: "123", phone: "9876543210", logo_path: null, accepting_orders: true },
      error: null,
    });
    mockCategoriesOrder2.mockResolvedValue({ data: [], error: null });
    mockItemsOrder2.mockResolvedValue({ data: [], error: null });
  });

  it("returns table_not_found when an active table does not exist", async () => {
    mockTableMaybeSingle.mockResolvedValue({ data: null, error: null });
    const res = await loadPublicMenuData(99);
    expect(res).toEqual({ status: "table_not_found" });
  });

  it("returns ready with table metadata for an active table", async () => {
    mockTableMaybeSingle.mockResolvedValue({
      data: { id: "t-5", number: 5, label: "Patio" },
      error: null,
    });
    const res = await loadPublicMenuData(5);
    expect(res.status).toBe("ready");
    if (res.status === "ready") {
      expect(res.table).toEqual({ id: "t-5", number: 5, label: "Patio" });
    }
  });
});
