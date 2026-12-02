import { randomBytes } from "node:crypto";
import { body, handle, HttpError } from "@/lib/api";
import { OWNER_ROLES, requireTenant } from "@/lib/auth";
import { CHANNELS } from "@/lib/channelMeta";
import { createClient } from "@/lib/supabase/server";

const FIRST=["Aarav","Diya","Kabir","Meera","Rohan","Ananya","Vikram","Isha"];
export const POST=handle(async(req)=>{
 const t=await requireTenant(OWNER_ROLES,{write:true});
 const b=await body<{channel?:string}>(req);
 const code=String(b.channel??"SWIGGY").toUpperCase();
 const channel=CHANNELS[code];
 if(!channel||channel.kind==="pickup")throw new HttpError(422,"Unknown channel.");
 const supabase=await createClient();
 const {data:settings,error:settingsError}=await supabase.from("restaurant_settings").select("payment_methods").eq("restaurant_id",t.restaurantId).maybeSingle();
 if(settingsError)throw new HttpError(500,"Could not load payment settings.");
 const methods=(settings?.payment_methods??{cash:true,upi:true,card:false}) as {cash?:boolean;upi?:boolean;card?:boolean};
 const method=methods.cash?"cash":methods.upi?"upi":methods.card?"card":null;
 if(!method)throw new HttpError(422,"Enable a payment method before simulating channel orders.");
 const {data:branch,error:branchError}=await supabase.from("branches").select("id").eq("restaurant_id",t.restaurantId).eq("active",true).order("created_at").limit(1).maybeSingle();
 if(branchError)throw new HttpError(500,"Could not load branches.");
 if(!branch)throw new HttpError(422,"Create a branch first (Tables & NFC) before using channels.");
 const {data:existing}=await supabase.from("tables").select("id,active").eq("restaurant_id",t.restaurantId).eq("code",code).maybeSingle();
 if(existing&&!existing.active)await supabase.from("tables").update({active:true}).eq("id",existing.id).eq("restaurant_id",t.restaurantId);
 if(!existing){
  const {error}=await supabase.from("tables").insert({restaurant_id:t.restaurantId,branch_id:branch.id,code,label:channel.name,seats:1,active:true});
  if(error&&error.code!=="23505")throw new HttpError(400,"Could not prepare a virtual channel table.");
 }
 const {data:menu,error:menuError}=await supabase.rpc("get_public_menu",{p_slug:t.restaurant.slug});
 if(menuError||!menu)throw new HttpError(500,"Could not load the menu.");
 const categories=(menu as {categories:{items:{id:string;name:string;variants:{id:string;is_default:boolean;available:boolean}[];customization_groups:{min_select:number}[]}[]}[]}).categories??[];
 const pool=categories.flatMap(c=>c.items).filter(i=>i.customization_groups.every(g=>g.min_select===0)&&i.variants.every(v=>v.available));
 if(!pool.length)throw new HttpError(422,"Add at least one available dish with optional customizations to the menu first.");
 const pick=pool.slice().sort(()=>Math.random()-.5).slice(0,Math.min(pool.length,1+Math.floor(Math.random()*3)));
 const ext=Math.floor(100000+Math.random()*900000);
 const items=pick.map(i=>({menu_item_id:i.id,variant_id:i.variants.find(v=>v.is_default)?.id??null,quantity:1+Math.floor(Math.random()*2),option_ids:[],instructions:""}));
 const clientKey=`sim-${code.toLowerCase()}-${randomBytes(6).toString("hex")}`;
 const {data:placed,error:placeError}=await supabase.rpc("place_guest_order",{
  p_slug:t.restaurant.slug,p_client_key:clientKey,p_items:items,p_payment_method:method,
  p_table_code:code,p_language:"en",p_coupon_code:null,p_notes:`${channel.name} #${ext} · ${FIRST[Math.floor(Math.random()*FIRST.length)]} (simulated)`,
 });
 if(placeError)throw new HttpError(422,placeError.message);
 const order=placed as {order_id:string;order_no:number};
 const {error:paidError}=await supabase.rpc("staff_mark_order_paid",{p_order_id:order.order_id});
 if(paidError)throw new HttpError(400,paidError.message);
 return {ok:true,orderNo:order.order_no};
});
