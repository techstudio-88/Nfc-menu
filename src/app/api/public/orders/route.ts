import { body, handle, HttpError } from "@/lib/api";
import { createClient } from "@/lib/supabase/server";
import type { OrderInput } from "@/lib/orders";

const recent = new Map<string, number[]>();

export const POST = handle(async (req) => {
  const b = await body<OrderInput & {
    slug: string; tableCode?: string; cardToken?: string; clientKey: string;
    notes?: string; paymentMethod: string; language?: string;
  }>(req);
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0] ?? "local";
  const now = Date.now();
  const hits = (recent.get(ip) ?? []).filter((t) => now - t < 60_000);
  if (hits.length >= 12) throw new HttpError(429, "Too many orders from this device. Please wait a minute.");
  recent.set(ip, [...hits, now]);

  const slug = String(b.slug ?? "").trim().toLowerCase();
  const clientKey = String(b.clientKey ?? "");
  if (!slug || clientKey.length < 8 || clientKey.length > 120) throw new HttpError(400, "Invalid order request.");
  if (!Array.isArray(b.items) || b.items.length < 1 || b.items.length > 30) throw new HttpError(400, "Your cart is empty or too large.");
  if (b.couponCode) throw new HttpError(422, "Coupon redemption is not enabled on this ordering endpoint yet.");
  if (b.paymentMethod === "online") throw new HttpError(422, "Online gateway checkout is not configured. Choose UPI or cash.");
  const paymentMethod = b.paymentMethod === "card" ? "card" : b.paymentMethod === "upi" ? "upi" : "cash";

  const supabase = await createClient();
  const { data: tableData, error: tableError } = await supabase.rpc("resolve_public_table", {
    p_slug: slug, p_table_code: b.tableCode ?? undefined, p_card_token: b.cardToken ?? undefined,
  });
  if (tableError) throw new HttpError(500, "Could not validate the restaurant table.");
  const table = tableData as { status: string; code?: string } | null;
  if (!table || table.status !== "ok" || !table.code) {
    throw new HttpError(422, table?.status === "card_inactive" ? "This NFC card has been deactivated." : "Scan a valid restaurant table QR/NFC tag.");
  }

  const items = b.items.map((item) => {
    const qty = Math.floor(Number(item.qty));
    if (!Number.isFinite(qty) || qty < 1 || qty > 50) throw new HttpError(400, "Invalid item quantity.");
    const optionIds = (Array.isArray(item.selections) ? item.selections : []).flatMap((selection) => {
      const count = Math.floor(Number(selection.qty));
      if (!selection.optionId || !Number.isFinite(count) || count < 1 || count > 10) throw new HttpError(400, "Invalid customization.");
      return Array.from({ length: count }, () => selection.optionId);
    });
    return {
      menu_item_id: item.itemId,
      variant_id: item.variantId ?? null,
      quantity: qty,
      option_ids: optionIds,
      instructions: String(item.instructions ?? "").slice(0, 300),
    };
  });

  const { data, error } = await supabase.rpc("place_guest_order", {
    p_slug: slug,
    p_client_key: clientKey,
    p_items: items,
    p_payment_method: paymentMethod,
    p_table_code: table.code,
    p_language: String(b.language ?? "en").slice(0, 12),
    p_notes: String(b.notes ?? "").slice(0, 1000),
  });
  if (error) {
    const message = error.message.includes("unavailable") || error.message.includes("Invalid") ? error.message : "Could not place your order. Please try again.";
    throw new HttpError(422, message);
  }
  const order = data as { order_id: string; order_no: number; public_token: string; total_paise: number; status: string };
  return {
    id: order.order_id, token: order.public_token, orderNo: order.order_no,
    total: order.total_paise, status: order.status === "existing" ? "placed" : order.status,
    paymentMethod, duplicate: order.status === "existing",
  };
});
