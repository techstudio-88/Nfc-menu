import { randomUUID } from "node:crypto";
import { handle, HttpError } from "@/lib/api";
import { OWNER_ROLES, requireTenant } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const IMG = ["image/jpeg", "image/png", "image/webp", "image/avif"];
const extFor = (mime: string) => mime === "image/jpeg" ? "jpg" : mime === "image/png" ? "png" : mime === "image/avif" ? "avif" : "webp";

export const POST = handle(async (req) => {
  const t = await requireTenant(OWNER_ROLES, { write: true });
  const form = await req.formData();
  const file = form.get("file");
  const thumb = form.get("thumbnail");
  const kind = String(form.get("kind") ?? "image");
  if (!(file instanceof File)) throw new HttpError(400, "No file uploaded.");
  if (!["image", "model", "logo"].includes(kind)) throw new HttpError(400, "Invalid asset kind.");
  let mime = file.type;
  if (kind === "model") {
    if (!/\.glb$/i.test(file.name) || mime !== "model/gltf-binary") throw new HttpError(400, "Please upload a binary glTF (.glb) file.");
    if (file.size > 25 * 1024 * 1024) throw new HttpError(400, "3D models are limited to 25 MB.");
  } else {
    if (!IMG.includes(mime)) throw new HttpError(400, "Images must be JPEG, PNG, WebP or AVIF.");
    if (file.size > 4 * 1024 * 1024) throw new HttpError(400, "Optimized images must be under 4 MB.");
  }

  const supabase = await createClient();
  const id = randomUUID();
  const ext = kind === "model" ? "glb" : extFor(mime);
  const storagePath = `${t.restaurantId}/${id}.${ext}`;
  const { error: uploadError } = await supabase.storage.from("tapmenu-assets").upload(storagePath, file, {
    contentType: mime, upsert: false, cacheControl: "31536000",
  });
  if (uploadError) throw new HttpError(503, "Photo storage is temporarily unavailable. Please try again.");

  let thumbnailPath: string | null = null;
  if (kind !== "model" && thumb instanceof File && thumb.size > 0 && thumb.size <= 512 * 1024 && thumb.type === "image/webp") {
    thumbnailPath = `${t.restaurantId}/${id}-thumb.webp`;
    const { error } = await supabase.storage.from("tapmenu-assets").upload(thumbnailPath, thumb, {
      contentType: "image/webp", upsert: false, cacheControl: "31536000",
    });
    if (error) {
      await supabase.storage.from("tapmenu-assets").remove([storagePath]);
      throw new HttpError(503, "Thumbnail upload failed. Please retry.");
    }
  }

  const { data: asset, error: insertError } = await supabase.from("food_assets").insert({
    id, restaurant_id: t.restaurantId, kind, filename: file.name.slice(0, 120), mime,
    size: file.size, storage_bucket: "tapmenu-assets", storage_path: storagePath, thumbnail_path: thumbnailPath,
  }).select("id").single();
  if (insertError || !asset) {
    await supabase.storage.from("tapmenu-assets").remove([storagePath, ...(thumbnailPath ? [thumbnailPath] : [])]);
    throw new HttpError(500, "Could not save asset metadata.");
  }
  return {
    id: asset.id, url: `/api/assets/${asset.id}`,
    thumbnailUrl: thumbnailPath ? `/api/assets/${asset.id}?variant=thumb` : null,
    storage: "supabase",
  };
});
