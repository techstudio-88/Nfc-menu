import { body, handle, HttpError } from "@/lib/api";
import { ALL_STAFF, requireTenant } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
export const PATCH=handle(async(req)=>{
 const t=await requireTenant(ALL_STAFF,{write:true});
 if(!t.employeeId)throw new HttpError(400,"No employee profile.");
 const b=await body<{onDuty?:boolean}>(req);
 const supabase=await createClient();
 const {error}=await supabase.from("employees").update({on_duty:!!b.onDuty}).eq("id",t.employeeId).eq("restaurant_id",t.restaurantId);
 if(error)throw new HttpError(400,error.message);
 return {ok:true};
});