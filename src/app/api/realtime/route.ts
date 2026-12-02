import { handle, HttpError, isUuid } from "@/lib/api";
import { ALL_STAFF, requireTenant } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const dynamic="force-dynamic";
export const GET=handle(async(req)=>{
 const t=await requireTenant(ALL_STAFF);
 const sp=req.nextUrl.searchParams,scope=sp.get("scope")??"owner";
 const supabase=await createClient();
 const {data:settings}=await supabase.from("restaurant_settings").select("sound_enabled,new_order_sound").eq("restaurant_id",t.restaurantId).maybeSingle();
 const sound={enabled:settings?.sound_enabled??true,name:settings?.new_order_sound??"chime"};
 const {data:latestRow,error:latestError}=await supabase.from("notifications").select("id").eq("restaurant_id",t.restaurantId).order("id",{ascending:false}).limit(1).maybeSingle();
 if(latestError)throw new HttpError(500,"Could not load notifications.");
 const latest=Number(latestRow?.id??0);
 const sinceRaw=sp.get("since");
 if(sinceRaw===null)return {events:[],cursor:latest,sound};
 const since=Math.max(0,Number(sinceRaw)||0);
 let query=supabase.from("notifications").select("*").eq("restaurant_id",t.restaurantId).gt("id",since).order("id",{ascending:true}).limit(50);
 if(scope==="owner"){
  if(!["owner","manager"].includes(t.role))throw new HttpError(403,"Not allowed.");
  query=query.eq("target_type","owner");
 }else if(scope==="kitchen"){
  if(!["owner","manager","kitchen"].includes(t.role))throw new HttpError(403,"Not allowed.");
  query=query.eq("target_type","station");
  const station=sp.get("station");
  if(station){if(!isUuid(station))throw new HttpError(400,"Invalid station.");query=query.eq("target_id",station);}
 }else if(scope==="staff"){
  if(!t.employeeId)return {events:[],cursor:Math.max(since,latest),sound};
  query=query.eq("target_type","employee").eq("target_id",t.employeeId);
 }else throw new HttpError(400,"Unknown scope.");
 const {data,error}=await query;
 if(error)throw new HttpError(500,"Could not load notifications.");
 const events=data??[];
 if(events.length){
  await supabase.from("notifications").update({delivered_at:new Date().toISOString()}).in("id",events.map(e=>e.id)).eq("restaurant_id",t.restaurantId);
 }
 const cursor=events.length===50?Number(events[events.length-1].id):Math.max(since,latest);
 return {events:events.map(e=>({id:e.id,type:e.type,title:e.title,body:e.body,orderId:e.order_id,createdAt:e.created_at})),cursor,sound};
});
