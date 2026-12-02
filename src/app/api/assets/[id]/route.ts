import { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!isUuid(id)) return new Response("Not found", { status: 404 });
  const supabase = await createClient();
  const thumbnail = req.nextUrl.searchParams.get("variant") === "thumb";
  const { data: publicAsset } = await supabase.rpc("get_public_asset", { p_asset_id: id, p_thumbnail: thumbnail });
  let asset = publicAsset as { bucket: string; path: string; mime: string } | null;
  if (!asset) {
    const { data } = await supabase.from("food_assets").select("storage_bucket,storage_path,thumbnail_path,mime").eq("id", id).maybeSingle();
    if (!data || !data.storage_bucket || !data.storage_path) return new Response("Not found", { status: 404 });
    asset = { bucket: data.storage_bucket, path: thumbnail && data.thumbnail_path ? data.thumbnail_path : data.storage_path, mime: data.mime };
  }
  const { data: url } = supabase.storage.from(asset.bucket).getPublicUrl(asset.path);
  if (!url.publicUrl) return new Response("Asset unavailable", { status: 503 });
  return Response.redirect(url.publicUrl, 302);
}
