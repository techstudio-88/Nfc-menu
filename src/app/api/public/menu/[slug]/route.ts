import { handle, HttpError } from "@/lib/api";
import { createPublicClient } from "@/lib/supabase/server";
import { nowHHMM, withinSchedule } from "@/lib/pricing";

export const dynamic = "force-dynamic";

type PublicOption = { id: string; name: string; price_paise: number; price_by_size?: Record<string, number>; is_default: boolean; layer: string | null };
type PublicGroup = { id: string; name: string; kind: "choice" | "add" | "remove"; min_select: number; max_select: number; allow_quantity: boolean; max_qty: number; rule: unknown; translations: Record<string, { name?: string }>; options: PublicOption[] };
type PublicItem = {
  id: string; name: string; description: string; translations: Record<string, { name?: string; description?: string }>;
  ingredients: string[]; base_price_paise: number; image_url: string | null; image_asset_id?: string | null;
  available_from: string | null; available_to: string | null; station_id: string | null;
  model_asset_id?: string | null; visual: string; featured: boolean; prep_minutes: number;
  variants: { id: string; name: string; price_delta_paise: number; is_default: boolean }[];
  customization_groups: PublicGroup[];
};

export const GET = handle(async (req, ctx) => {
  const { slug } = await ctx.params;
  const supabase = createPublicClient();
  const { data, error } = await supabase.rpc("get_public_menu", { p_slug: slug.toLowerCase() });
  if (error) throw new HttpError(500, "Could not load this restaurant menu.");
  if (!data) throw new HttpError(404, "Restaurant not found or not published.");

  const payload = data as unknown as {
    restaurant: { id: string; name: string; slug: string; tagline: string; logo_asset_id: string | null; cover_asset_id: string | null; primary_color: string; accent_color: string; theme: string; default_language: string; languages: string[] };
    settings: { currency: string; timezone: string; tax_rate_bps: number; tax_label: string; service_charge_bps: number; fee_paise: number; fee_label: string; auto_discount_bps: number; ordering_enabled: boolean; payment_methods: { cash?: boolean; upi?: boolean; card?: boolean } } | null;
    categories: ( { id: string; name: string; description: string; translations: Record<string, { name?: string; description?: string }>; sort: number; available_from: string | null; available_to: string | null; items: PublicItem[] } )[];
  };

  const params = req.nextUrl.searchParams;
  const { data: tableData, error: tableError } = await supabase.rpc("resolve_public_table", {
    p_slug: slug.toLowerCase(),
    p_table_code: params.get("table") ?? undefined,
    p_card_token: params.get("c") ?? undefined,
  });
  if (tableError) throw new HttpError(500, "Could not validate the table.");
  const table = tableData as { status: string; code?: string } | null;
  const s = payload.settings;
  const now = nowHHMM(s?.timezone ?? "Asia/Kolkata");
  const categoryAvailable = new Map(payload.categories.map((category) => [category.id, withinSchedule(category.available_from, category.available_to, now)]));
  const categories = payload.categories.map((category) => ({
    id: category.id, name: category.name, description: category.description,
    translations: category.translations, stationId: null, availableNow: categoryAvailable.get(category.id) ?? true,
  }));
  const items = payload.categories.flatMap((category) => category.items.map((item) => ({
    id: item.id, categoryId: category.id, name: item.name, description: item.description,
    translations: item.translations, ingredients: item.ingredients,
    basePrice: item.base_price_paise, imageUrl: item.image_asset_id ? `/api/assets/${item.image_asset_id}` : item.image_url,
    modelUrl: item.model_asset_id ? `/api/assets/${item.model_asset_id}` : null,
    visual: item.visual, available: true, availableNow: (categoryAvailable.get(category.id) ?? true) && withinSchedule(item.available_from, item.available_to, now), featured: item.featured,
    prepMinutes: item.prep_minutes, stationId: item.station_id,
    variants: item.variants.map((v) => ({ id: v.id, name: v.name, priceDelta: v.price_delta_paise, isDefault: v.is_default, available: true })),
    groups: item.customization_groups.map((g) => ({
      id: g.id, name: g.name, kind: g.kind, minSelect: g.min_select, maxSelect: g.max_select,
      allowQuantity: g.allow_quantity, maxQty: g.max_qty, rule: g.rule, translations: g.translations,
      options: g.options.map((o) => ({ id: o.id, name: o.name, price: o.price_paise, priceBySize: o.price_by_size ?? {}, available: true, isDefault: o.is_default, layer: o.layer })),
    })),
  })));

  return {
    restaurant: {
      name: payload.restaurant.name, slug: payload.restaurant.slug, tagline: payload.restaurant.tagline,
      logoUrl: payload.restaurant.logo_asset_id ? `/api/assets/${payload.restaurant.logo_asset_id}` : null,
      coverUrl: payload.restaurant.cover_asset_id ? `/api/assets/${payload.restaurant.cover_asset_id}` : null,
      primaryColor: payload.restaurant.primary_color, accentColor: payload.restaurant.accent_color,
      theme: payload.restaurant.theme, defaultLanguage: payload.restaurant.default_language, languages: payload.restaurant.languages,
    },
    suspended: false,
    settings: {
      currency: s?.currency ?? "INR", taxRateBps: s?.tax_rate_bps ?? 0, taxLabel: s?.tax_label ?? "Tax",
      serviceChargeBps: s?.service_charge_bps ?? 0, feeCents: s?.fee_paise ?? 0, feeLabel: s?.fee_label ?? "Fee", autoDiscountBps: s?.auto_discount_bps ?? 0,
      orderingEnabled: s?.ordering_enabled ?? true,
      paymentMethods: Object.entries((s?.payment_methods ?? { cash: true, upi: true }) as { cash?: boolean; upi?: boolean; card?: boolean }).filter(([, enabled]) => enabled).map(([method]) => method),
    },
    table: table?.status === "ok" ? { status: "ok", code: table.code } : { status: table?.status ?? "missing" },
    menu: { categories, items },
  };
});
