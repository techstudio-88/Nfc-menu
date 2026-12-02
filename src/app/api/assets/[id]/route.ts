import { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!isUuid(id)) return new Response("Not found", { status: 404 });
  const supabase = await createClient();
  const thumbnail = req.nextUrl.searchParams.get("variant") === "thumb";
  const { data: publicAsset, error: publicError } = await supabase.rpc("get_public_asset", { p_asset_id: id, p_thumbnail: thumbnail });
  let asset = publicAsset as { bucket: string; path: string; mime: string } | null;
  if (!asset) {
    const { data, error } = await supabase.from("food_assets")
      .select("storage_bucket,storage_path,thumbnail_path,mime")
      .eq("id", id).maybeSingle();
    if (error || !data || !data.storage_bucket || !data.storage_path) return new Response("Not found", { status: 404 });
    asset = { bucket: data.storage_bucket, path: thumbnail && data.thumbnail_path ? data.thumbnail_path : data.storage_path, mime: data.mime };
  }
  const { data, error } = await supabase.storage.from(asset.bucket).createSignedUrl(asset.path, 60 * 30);
  if (error || !data?.signedUrl) return new Response("Asset unavailable", { status: 404 });
  return new Response(null, {
    status: 302,
    headers: { Location: data.signedUrl, "Cache-Control": "private, max-age=60", "X-Content-Type-Options": "nosniff" },
  });
}
