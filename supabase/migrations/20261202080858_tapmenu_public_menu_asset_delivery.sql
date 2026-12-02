-- Menu media is intended to be public once referenced by a published menu.
update storage.buckets set public=true where id='tapmenu-assets';

create or replace function public.get_public_asset(p_asset_id uuid,p_thumbnail boolean default false)
returns jsonb language sql stable security definer set search_path=''
as $$
 select jsonb_build_object('bucket',a.storage_bucket,'path',case when p_thumbnail and a.thumbnail_path is not null then a.thumbnail_path else a.storage_path end,'mime',a.mime)
 from public.food_assets a
 join public.restaurants r on r.id=a.restaurant_id and r.status='active'
 where a.id=p_asset_id and (
  r.logo_asset_id=a.id or r.cover_asset_id=a.id
  or exists(select 1 from public.menu_items i where i.restaurant_id=r.id and i.available and (i.image_asset_id=a.id or i.model_asset_id=a.id))
 )
$$;
revoke all on function public.get_public_asset(uuid,boolean) from public;
grant execute on function public.get_public_asset(uuid,boolean) to anon,authenticated;
