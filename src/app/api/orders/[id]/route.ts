import { body, handle, HttpError, isUuid } from "@/lib/api";
import { ALL_STAFF, requireTenant } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const POST=handle(async(req,ctx)=>{
 const {id}=await ctx.params;
 if(!isUuid(id))throw new HttpError(400,"Invalid order.");
 const t=await requireTenant(ALL_STAFF,{write:true});
 const b=await body<{action:string;to?:string;note?:string;stationId?:string;employeeId?:string|null;value?:boolean}>(req);
 const supabase=await createClient();
 let result;
 switch(b.action){
  case "status":
   result=await supabase.rpc("staff_change_order_status",{p_order_id:id,p_to_status:String(b.to??""),p_note:String(b.note??"").slice(0,200)});
   break;
  case "station":
   if(!isUuid(b.stationId))throw new HttpError(400,"Invalid station.");
   result=await supabase.rpc("staff_change_kitchen_status",{p_order_id:id,p_station_id:b.stationId!,p_to_status:String(b.to??"")});
   break;
  case "assign":
   if(!["owner","manager"].includes(t.role))throw new HttpError(403,"Management role required.");
   if(b.employeeId&&!isUuid(b.employeeId))throw new HttpError(400,"Invalid employee.");
   result=await supabase.rpc("staff_assign_order",{p_order_id:id,p_employee_id:(b.employeeId??null) as unknown as string});
   break;
  case "paid":
   result=await supabase.rpc("staff_mark_order_paid",{p_order_id:id});
   break;
  case "priority":
   if(!["owner","manager","kitchen"].includes(t.role))throw new HttpError(403,"Not allowed.");
   result=await supabase.rpc("staff_set_order_priority",{p_order_id:id,p_priority:!!b.value});
   break;
  default: throw new HttpError(400,"Unknown action.");
 }
 if(result.error)throw new HttpError(400,result.error.message);
 return (result.data??{ok:true}) as unknown as Record<string,unknown>;
});
