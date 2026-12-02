import { randomUUID } from "node:crypto";
import { body, handle, HttpError } from "@/lib/api";
import { requireTenant } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { CHANNELS } from "@/lib/channelMeta";
import type { OrderInput } from "@/lib/order-types";

export const POST=handle(async(req)=>{
 const t=await requireTenant(["owner","manager","waiter","cashier"],{write:true});
 const b=await body<OrderInput&{tableCode:string;notes?:string;paymentMethod?:string;collect?:boolean;customerName?:string}>(req);
 if(!b.items?.length)throw new HttpError(422,"Add at least one item.");
 let tableCode=String(b.tableCode??"").trim().toUpperCase();
 if(!tableCode)throw new HttpError(422,"Choose a table, takeaway or delivery.");
 const channel=CHANNELS[tableCode]?tableCode:"";
 if(channel)tableCode="";
 const supabase=await createClient();
 const {data:settings}=await supabase.from("restaurant_settings").select("payment_methods").eq("restaurant_id",t.restaurantId).maybeSingle();
 const methods=(settings?.payment_methods??{cash:true,upi:true,card:false}) as {cash?:boolean;upi?:boolean;card?:boolean};
 const allowed=[...(methods.cash?["cash"]:[]),...(methods.upi?["upi"]:[]),...(methods.card?["card"]:[])];
 const paymentMethod=b.paymentMethod&&allowed.includes(b.paymentMethod)?b.paymentMethod:allowed[0]??"cash";
 const items=b.items.map(item=>{
  const qty=Math.floor(Number(item.qty));
  if(!Number.isFinite(qty)||qty<1||qty>50)throw new HttpError(422,"Invalid item quantity.");
  const optionIds=(item.selections??[]).flatMap(s=>{
   const count=Math.floor(Number(s.qty));
   if(!s.optionId||!Number.isFinite(count)||count<1||count>10)throw new HttpError(422,"Invalid customization.");
   return Array.from({length:count},()=>s.optionId);
  });
  return {menu_item_id:item.itemId,variant_id:item.variantId??null,quantity:qty,option_ids:optionIds,instructions:String(item.instructions??"").slice(0,300)};
 });
 const notes=[channel?"Channel: "+channel:"",b.customerName?"Customer: "+b.customerName:"",String(b.notes??"")].filter(Boolean).join(" · ").slice(0,1000);
 const {data,error}=await supabase.rpc("place_guest_order",{
  p_slug:t.restaurant.slug,p_client_key:"pos-"+randomUUID(),p_items:items,p_payment_method:paymentMethod,
  p_table_code:tableCode,p_language:"en",p_notes:notes,p_coupon_code:null,
 });
 if(error)throw new HttpError(422,error.message);
 const placed=data as {order_id:string;order_no:number;total_paise:number};
 if(b.collect){
  const {error:paidError}=await supabase.rpc("staff_mark_order_paid",{p_order_id:placed.order_id});
  if(paidError)throw new HttpError(400,paidError.message);
 }
 return {ok:true,id:placed.order_id,orderNo:placed.order_no,total:placed.total_paise};
});
