-- Private asset bucket: issue signed URLs only for public menu assets or assets belonging to the signed-in tenant.
drop policy if exists tapmenu_public_menu_assets_read on storage.objects;
create policy tapmenu_public_menu_assets_read
on storage.objects for select to anon, authenticated
using (
 bucket_id='tapmenu-assets'
 and exists (
  select 1 from public.food_assets a
  join public.restaurants r on r.id=a.restaurant_id and r.status='active'
  where a.storage_bucket=storage.objects.bucket_id
   and (a.storage_path=storage.objects.name or a.thumbnail_path=storage.objects.name)
   and (
    r.logo_asset_id=a.id or r.cover_asset_id=a.id
    or exists(select 1 from public.menu_items i where i.restaurant_id=r.id and i.available and (i.image_asset_id=a.id or i.model_asset_id=a.id))
   )
 )
);
drop policy if exists tapmenu_member_assets_read on storage.objects;
create policy tapmenu_member_assets_read
on storage.objects for select to authenticated
using (
 bucket_id='tapmenu-assets'
 and exists (
  select 1 from public.food_assets a
  where a.storage_bucket=storage.objects.bucket_id
   and (a.storage_path=storage.objects.name or a.thumbnail_path=storage.objects.name)
   and tapmenu_private.is_restaurant_member(a.restaurant_id)
 )
);