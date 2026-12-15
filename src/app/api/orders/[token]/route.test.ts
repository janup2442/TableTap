// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const VALID_TOKEN = "a".repeat(43);

let mockOrderRow: Record<string, unknown> | null = null;
let mockOrdersAheadCount = 2;
const mockSelectedColumns: string[] = [];
const mockUpdateCalls: unknown[] = [];

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      if (table === "orders") {
        return {
          select: (cols: string, opts?: { count?: string; head?: boolean }) => {
            mockSelectedColumns.push(cols);
            if (opts?.head) {
              return {
                in: () => ({
                  lt: async () => ({ count: mockOrdersAheadCount, error: null }),
                }),
              };
            }
            return {
              eq: () => ({
                maybeSingle: async () => ({ data: mockOrderRow, error: null }),
              }),
            };
          },
          update: (payload: unknown) => {
            mockUpdateCalls.push(payload);
            return {
              eq: () => ({
                eq: () => ({
                  select: () => ({
                    maybeSingle: async () => ({
                      data: { status: "cancelled" },
                      error: null,
                    }),
                  }),
                }),
              }),
            };
          },
        };
      }
      if (table === "order_items") {
        return {
          select: () => ({
            eq: () => ({
              order: async () => ({
                data: [
                  {
                    id: "oi-1",
                    menu_item_id: "mi-1",
                    name_snapshot: "Masala Chai",
                    price_paise_snapshot: 4000,
                    quantity: 2,
                  },
                ],
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === "cafe") {
        return {
          select: () => ({
            limit: () => ({
              maybeSingle: async () => ({
                data: {
                  name: "Chai Sahi",
                  address: "MG Road",
                  phone: "9876543210",
                  logo_path: null,
                  base_minutes: 10,
                  per_order_minutes: 4,
                },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === "tables") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: { number: 3, label: "Window" },
                error: null,
              }),
            }),
          }),
        };
      }
      throw new Error(`Unexpected table ${table}`);
    },
  }),
}));

import { GET } from "./route";

describe("GET /api/orders/[token]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSelectedColumns.length = 0;
    mockUpdateCalls.length = 0;
    mockOrdersAheadCount = 2;
    mockOrderRow = {
      id: "ord-1",
      token: VALID_TOKEN,
      order_number: 12,
      order_date: "2026-12-15",
      type: "dine_in",
      table_id: "tbl-3",
      customer_name: "Aarav",
      status: "placed",
      payment_method: "cash",
      payment_status: "unpaid",
      total_paise: 8000,
      estimated_minutes: null,
      reject_reason: null,
      placed_at: new Date().toISOString(),
      ready_at: null,
      completed_at: null,
      created_at: new Date().toISOString(),
    };
  });

  it("returns 404 for malformed tokens", async () => {
    const res = await GET(new Request("http://localhost/api/orders/bad"), {
      params: Promise.resolve({ token: "bad" }),
    });
    expect(res.status).toBe(404);
  });

  it("never selects or returns customer_phone and computes wait estimate", async () => {
    const res = await GET(
      new Request(`http://localhost/api/orders/${VALID_TOKEN}`),
      { params: Promise.resolve({ token: VALID_TOKEN }) },
    );

    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");

    const body = await res.json();
    expect(mockSelectedColumns[0]).not.toContain("customer_phone");
    expect(JSON.stringify(body)).not.toContain("customer_phone");
    expect(body.order.order_number).toBe(12);
    expect(body.order.table_number).toBe(3);
    // 10 + 4 * 2 orders ahead
    expect(body.order.estimated_minutes).toBe(18);
  });

  it("hides wait estimate once order is Ready to pick", async () => {
    mockOrderRow!.status = "ready";
    const res = await GET(
      new Request(`http://localhost/api/orders/${VALID_TOKEN}`),
      { params: Promise.resolve({ token: VALID_TOKEN }) },
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.order.estimated_minutes).toBeNull();
  });

  it("lazily expires pending_payment orders past 15 minutes", async () => {
    mockOrderRow!.status = "pending_payment";
    mockOrderRow!.created_at = new Date(
      Date.now() - 16 * 60 * 1000,
    ).toISOString();

    const res = await GET(
      new Request(`http://localhost/api/orders/${VALID_TOKEN}`),
      { params: Promise.resolve({ token: VALID_TOKEN }) },
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.order.status).toBe("cancelled");
    expect(mockUpdateCalls).toEqual([{ status: "cancelled" }]);
  });
});
