import { body, handle, HttpError } from "@/lib/api";
import { createPublicClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const GET = handle(async (_req, ctx) => {
  const { token } = await ctx.params;
  const supabase = createPublicClient();
  const { data, error } = await supabase.rpc("get_guest_order_status", { p_public_token: token });
  if (error) throw new HttpError(500, "Could not load order status.");
  if (!data) throw new HttpError(404, "Order not found.");
  const result = data as {
    order: Record<string, unknown>;
    feedback: { rating: number; comment: string } | null;
    restaurant: { name: string; slug: string; primary_color: string; accent_color: string; logo_asset_id: string | null };
  };
  const o = result.order;
  return {
    order: {
      id: o.id, orderNo: o.order_no, status: o.status, paymentStatus: o.payment_status,
      total: o.total_paise, currency: o.currency, paymentMethod: o.payment_method,
      tableCode: o.table_code, notes: o.notes, createdAt: o.created_at, updatedAt: o.updated_at,
      publicToken: o.public_token,
      items: Array.isArray(o.items) ? o.items.map((item) => {
        const i = item as Record<string, unknown>;
        return { id: i.id, name: i.name, quantity: i.quantity, unitPrice: i.unit_price_paise, lineTotal: i.line_total_paise, instructions: i.instructions, status: i.status };
      }) : [],
    },
    feedback: result.feedback,
    restaurant: {
      name: result.restaurant.name, slug: result.restaurant.slug,
      primaryColor: result.restaurant.primary_color, accentColor: result.restaurant.accent_color,
      logoUrl: result.restaurant.logo_asset_id ? `/api/assets/${result.restaurant.logo_asset_id}` : null,
    },
  };
});

export const POST = handle(async (req, ctx) => {
  const { token } = await ctx.params;
  const b = await body<{ action: string; rating?: number; comment?: string }>(req);
  const supabase = await createClient();
  if (b.action === "feedback") {
    const rating = Math.round(Number(b.rating));
    if (!(rating >= 1 && rating <= 5)) throw new HttpError(400, "Rating must be 1–5.");
    const { data, error } = await supabase.rpc("submit_guest_feedback", {
      p_public_token: token, p_rating: rating, p_comment: String(b.comment ?? "").slice(0, 500),
    });
    if (error) throw new HttpError(error.message.includes("already") ? 409 : 400, error.message);
    return (data ?? { ok: true }) as unknown as Record<string,unknown>;
  }
  if (b.action === "checkout" || b.action === "confirm") {
    throw new HttpError(422, "Online gateway checkout is not enabled for this greenfield backend yet.");
  }
  throw new HttpError(400, "Unknown action.");
});
