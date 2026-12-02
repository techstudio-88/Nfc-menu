import { body, handle, HttpError, isUuid } from "@/lib/api";
import { ALL_STAFF, requireTenant } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const dynamic="force-dynamic";
export const GET=handle(async()=>{
 const t=await requireTenant(["owner","manager","waiter"]);
 const supabase=await createClient();
 const {data,error}=await supabase.from("assistance_requests").select("*")
  .eq("restaurant_id",t.restaurantId).eq("status","open").order("created_at",{ascending:false}).limit(50);
 if(error)throw new HttpError(500,"Could not load assistance requests.");
 return {rows:(data??[]).map(x=>({id:x.id,restaurantId:x.restaurant_id,tableId:x.table_id,tableCode:x.table_code,kind:x.kind,message:x.message,status:x.status,createdAt:x.created_at,resolvedAt:x.resolved_at}))};
});
export const POST=handle(async(req)=>{
 const t=await requireTenant(ALL_STAFF,{write:true});
 const b=await body<{id:string}>(req);
 if(!isUuid(b.id))throw new HttpError(400,"Invalid id.");
 const supabase=await createClient();
 const {data,error}=await supabase.from("assistance_requests").update({status:"resolved",resolved_at:new Date().toISOString()})
  .eq("id",b.id).eq("restaurant_id",t.restaurantId).select("id").maybeSingle();
 if(error)throw new HttpError(400,error.message);
 if(!data)throw new HttpError(404,"Assistance request not found.");
 return {ok:true};
});
