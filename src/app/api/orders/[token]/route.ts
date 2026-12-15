import { NextResponse } from "next/server";
import { loadPublicOrderByToken } from "@/lib/orders/readOrder";

export async function GET(
  _request: Request,
  context: { params: Promise<{ token: string }> },
) {
  const { token } = await context.params;
  const result = await loadPublicOrderByToken(token);

  if (result.status === "not_found") {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }
  if (result.status === "unavailable") {
    return NextResponse.json(
      { error: "Order status is temporarily unavailable." },
      { status: 503 },
    );
  }

  return NextResponse.json(
    { order: result.order },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}
