import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { OrderStatus } from "@/lib/orders/estimate";
import { log } from "@/lib/log";

/**
 * Broadcasts `{ status, estimatedMinutes }` over Supabase Realtime REST
 * (`httpSend`) on `order:<token>` so connected customer pages update without
 * polling delay (Requirement 9.6). Best-effort; never throws on failure.
 */
export async function broadcastOrderUpdate(
  token: string,
  payload: {
    status: OrderStatus;
    estimatedMinutes: number | null;
  },
): Promise<void> {
  try {
    const admin = createAdminClient();
    const channel = admin.channel(`order:${token}`);
    const result = await channel.httpSend("status_changed", payload);
    void admin.removeChannel(channel);

    if (!result.success) {
      log.warn("realtime.broadcast.failed", {
        status: payload.status,
        httpStatus: result.status,
        message: result.error,
      });
    }
  } catch (err) {
    log.warn("realtime.broadcast.exception", {
      status: payload.status,
      message: err instanceof Error ? err.message : "unknown",
    });
  }
}
