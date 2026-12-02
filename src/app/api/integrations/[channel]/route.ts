import { createHmac, timingSafeEqual } from "node:crypto";
import { handle, HttpError } from "@/lib/api";
import { CHANNELS } from "@/lib/channelMeta";
import { createAdminClient } from "@/lib/supabase/admin";

type Incoming={restaurant:string;externalId:string;customerName?:string;notes?:string;paid?:boolean;items:{itemId?:string;name?:string;variantId?:string|null;qty:number;instructions?:string}[]};
function verify(raw:string,header:string|null,secret:string){
 if(!header)return false;
 const given=header.replace(/^sha256=/i,"").trim();
 const want=createHmac("sha256",secret).update(raw).digest("hex");
 const a=Buffer.from(given),b=Buffer.from(want);
 return a.length===b.length&&timingSafeEqual(a,b);
}
export const POST=handle(async(req,ctx)=>{
 const {channel}=await ctx.params,code=channel.toUpperCase();
 if(!CHANNELS[code]||CHANNELS[code].kind==="pickup")throw new HttpError(404,"Unknown channel.");
 const secret=process.env.INTEGRATION_WEBHOOK_SECRET;
 if(!secret)throw new HttpError(503,"Integrations are not configured.");
 const raw=await req.text();
 if(!verify(raw,req.headers.get("x-tapmenu-signature"),secret))throw new HttpError(401,"Invalid signature.");
 let b:Incoming;try{b=JSON.parse(raw) as Incoming;}catch{throw new HttpError(400,"Invalid JSON body.");}
 if(!b.externalId||!Array.isArray(b.items)||!b.items.length||b.items.length>30)throw new HttpError(422,"externalId and items are required.");
 let admin;try{admin=createAdminClient();}catch{throw new HttpError(503,"Supabase webhook credentials are not configured.");}
 const {data:restaurant,error:restaurantError}=await admin.from("restaurants").select("id,slug,status").eq("slug",String(b.restaurant??"").trim().toLowerCase()).maybeSingle();
 if(restaurantError||!restaurant||restaurant.status!=="active")throw new HttpError(404,"Restaurant not found.");
 const [{data:settings},{data:menu},{data:branch}]=await Promise.all([
  admin.from("restaurant_settings").select("payment_methods").eq("restaurant_id",restaurant.id).maybeSingle(),
  admin.rpc("get_public_menu",{p_slug:restaurant.slug}),
  admin.from("branches").select("id").eq("restaurant_id",restaurant.id).eq("active",true).order("created_at").limit(1).maybeSingle(),
 ]);
 if(!branch)throw new HttpError(422,"Restaurant must have an active branch before receiving channel orders.");
 const {data:table}=await admin.from("tables").select("id,active").eq("restaurant_id",restaurant.id).eq("code",code).maybeSingle();
 if(!table){
  const {error}=await admin.from("tables").insert({restaurant_id:restaurant.id,branch_id:branch.id,code,label:CHANNELS[code].name,seats:1,active:true});
  if(error&&error.code!=="23505")throw new HttpError(400,"Could not prepare the channel table.");
 }else if(!table.active){
  const {error}=await admin.from("tables").update({active:true}).eq("id",table.id);
  if(error)throw new HttpError(400,"Could not reactivate the channel table.");
 }
 const menuItems=(menu as {categories:{items:{id:string;name:string;variants:{id:string;is_default:boolean;available:boolean}[]}[]}[]}|null)?.categories?.flatMap(c=>c.items)??[];
 const byName=new Map(menuItems.map(i=>[i.name.trim().toLowerCase(),i]));
 const methods=(settings?.payment_methods??{cash:true,upi:true,card:false}) as {cash?:boolean;upi?:boolean;card?:boolean};
 const method=methods.cash?"cash":methods.upi?"upi":methods.card?"card":null;
 if(!method)throw new HttpError(422,"No payment method is enabled for this restaurant.");
 const items=b.items.map(line=>{
  const found=line.itemId?menuItems.find(i=>i.id===line.itemId):byName.get(String(line.name??"").trim().toLowerCase());
  if(!found)throw new HttpError(422,`Could not match menu item "${line.name??line.itemId}".`);
  const qty=Math.max(1,Math.min(50,Math.floor(Number(line.qty)||1)));
  const variantId=line.variantId??found.variants.find(v=>v.is_default&&v.available)?.id??null;
  return {menu_item_id:found.id,variant_id:variantId,quantity:qty,option_ids:[],instructions:String(line.instructions??"").slice(0,300)};
 });
 const clientKey=`ext-${code.toLowerCase()}-${String(b.externalId).slice(0,60)}`.padEnd(8,"0");
 const {data:placed,error:placeError}=await admin.rpc("place_guest_order",{
  p_slug:restaurant.slug,p_client_key:clientKey,p_items:items,p_payment_method:method,p_table_code:code,
  p_language:"en",p_coupon_code:null,p_notes:`${CHANNELS[code].name} #${b.externalId}${b.customerName?" · "+b.customerName:""}${b.notes?" · "+b.notes:""}`.slice(0,1000),
 });
 if(placeError)throw new HttpError(422,placeError.message);
 const order=placed as {order_id:string;order_no:number;status:string};
 if(b.paid&&order.status!=="existing"){
  const now=new Date().toISOString();
  const [orderUpdate,paymentUpdate]=await Promise.all([
   admin.from("orders").update({payment_status:"paid",updated_at:now}).eq("id",order.order_id).eq("restaurant_id",restaurant.id),
   admin.from("payment_records").update({status:"paid",paid_at:now}).eq("order_id",order.order_id).eq("restaurant_id",restaurant.id).eq("status","pending"),
  ]);
  if(orderUpdate.error||paymentUpdate.error)throw new HttpError(500,"Order created but payment reconciliation failed; inspect the payment record.");
 }
 return {ok:true,orderNo:order.order_no,duplicate:order.status==="existing"};
});
