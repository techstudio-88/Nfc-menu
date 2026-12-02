import { body, handle, HttpError, isUuid } from "@/lib/api";
import { OWNER_ROLES, requireTenant } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const GET=handle(async()=>{
 const t=await requireTenant(OWNER_ROLES);
 const supabase=await createClient();
 const [itemsResult,inventoryResult,recipesResult]=await Promise.all([
  supabase.from("menu_items").select("id,name").eq("restaurant_id",t.restaurantId).order("name"),
  supabase.from("inventory_items").select("id,name,unit,cost_per_unit_paise,active").eq("restaurant_id",t.restaurantId).order("name"),
  supabase.from("menu_item_recipes").select("*").eq("restaurant_id",t.restaurantId),
 ]);
 if(itemsResult.error||inventoryResult.error||recipesResult.error)throw new HttpError(500,"Could not load recipe costing data.");
 const items=itemsResult.data??[],inventory=inventoryResult.data??[],recipes=recipesResult.data??[];
 const itemById=new Map(items.map(x=>[x.id,x])),ingredientById=new Map(inventory.map(x=>[x.id,x]));
 return {
  items,inventory:inventory.map(x=>({id:x.id,name:x.name,unit:x.unit,costPerUnit:x.cost_per_unit_paise,active:x.active})),
  recipes:recipes.map(x=>({id:x.id,menuItemId:x.menu_item_id,itemName:itemById.get(x.menu_item_id)?.name??"",inventoryItemId:x.inventory_item_id,ingredientName:ingredientById.get(x.inventory_item_id)?.name??"",unit:ingredientById.get(x.inventory_item_id)?.unit??"",quantityPerItem:x.quantity_per_item,costPerUnit:ingredientById.get(x.inventory_item_id)?.cost_per_unit_paise??0})),
 };
});

export const POST=handle(async(req)=>{
 const t=await requireTenant(OWNER_ROLES,{write:true});
 const b=await body<{menuItemId:string;inventoryItemId:string;quantityPerItem:number}>(req);
 const quantity=Number(b.quantityPerItem);
 if(!isUuid(b.menuItemId)||!isUuid(b.inventoryItemId))throw new HttpError(400,"Choose a valid dish and ingredient.");
 if(!Number.isFinite(quantity)||quantity<=0||quantity>1000000)throw new HttpError(422,"Quantity must be greater than zero.");
 const supabase=await createClient();
 const [item,ingredient]=await Promise.all([
  supabase.from("menu_items").select("id").eq("id",b.menuItemId).eq("restaurant_id",t.restaurantId).maybeSingle(),
  supabase.from("inventory_items").select("id").eq("id",b.inventoryItemId).eq("restaurant_id",t.restaurantId).maybeSingle(),
 ]);
 if(!item.data||!ingredient.data)throw new HttpError(404,"Dish or ingredient not found in this restaurant.");
 const {error}=await supabase.from("menu_item_recipes").upsert({restaurant_id:t.restaurantId,menu_item_id:b.menuItemId,inventory_item_id:b.inventoryItemId,quantity_per_item:quantity},{onConflict:"menu_item_id,inventory_item_id"});
 if(error)throw new HttpError(400,error.message);
 return {ok:true};
});

export const DELETE=handle(async(req)=>{
 const t=await requireTenant(OWNER_ROLES,{write:true});
 const id=req.nextUrl.searchParams.get("id")??"";
 if(!isUuid(id))throw new HttpError(400,"Invalid recipe.");
 const supabase=await createClient();
 const {error}=await supabase.from("menu_item_recipes").delete().eq("id",id).eq("restaurant_id",t.restaurantId);
 if(error)throw new HttpError(400,error.message);
 return {ok:true};
});
