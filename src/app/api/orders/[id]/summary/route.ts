import { handle, HttpError, isUuid } from "@/lib/api";
import { summarizeOrder } from "@/lib/ai";
import type { OrderView } from "@/lib/order-types";
import { ALL_STAFF, requireTenant } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const POST=handle(async(_req,ctx)=>{
 const {id}=await ctx.params;
 if(!isUuid(id))throw new HttpError(400,"Invalid order.");
 const t=await requireTenant(ALL_STAFF);
 const supabase=await createClient();
 const {data:o,error}=await supabase.from("orders").select("*").eq("id",id).eq("restaurant_id",t.restaurantId).maybeSingle();
 if(error)throw new HttpError(500,"Could not load this order.");
 if(!o)throw new HttpError(404,"Order not found.");
 const {data:items,error:itemError}=await supabase.from("order_items").select("*").eq("order_id",id).eq("restaurant_id",t.restaurantId);
 if(itemError)throw new HttpError(500,"Could not load order items.");
 const itemIds=(items??[]).map(i=>i.id);
 const [customResult,kitchenResult,historyResult,assignmentResult]=await Promise.all([
  itemIds.length?supabase.from("order_item_customizations").select("*").in("order_item_id",itemIds):Promise.resolve({data:[],error:null}),
  supabase.from("kitchen_order_items").select("station_id,status,started_at,ready_at,kitchen_stations(name)").eq("order_id",id),
  supabase.from("order_status_history").select("*").eq("order_id",id).order("created_at"),
  supabase.from("employee_assignments").select("employee_id,employees(name)").eq("order_id",id).maybeSingle(),
 ]);
 if(customResult.error||kitchenResult.error||historyResult.error||assignmentResult.error)throw new HttpError(500,"Could not load order preparation details.");
 const view={
  id:o.id,orderNo:o.order_no,status:o.status,tableCode:o.table_code,subtotal:o.subtotal_paise,discount:o.discount_paise,
  tax:o.tax_paise,serviceCharge:o.service_charge_paise,fees:o.fees_paise,total:o.total_paise,currency:o.currency,
  paymentMethod:o.payment_method,paymentStatus:o.payment_status,couponCode:o.coupon_code,notes:o.notes,
  aiSummary:o.ai_summary,priority:o.priority,publicToken:o.public_token,createdAt:o.created_at,updatedAt:o.updated_at,
  assignedEmployeeId:assignmentResult.data?.employee_id??null,
  assignedEmployeeName:(assignmentResult.data?.employees as unknown as {name:string}|null)?.name??null,
  items:(items??[]).map(i=>({
   id:i.id,name:i.name_snapshot,variantName:i.variant_name_snapshot,quantity:i.quantity,
   unitPrice:i.unit_price_paise,lineTotal:i.line_total_paise,instructions:i.instructions,
   stationId:i.station_id,stationName:i.station_name,
   customizations:(customResult.data??[]).filter(c=>c.order_item_id===i.id).map(c=>({
    groupName:c.group_name,optionName:c.option_name,action:c.action,quantity:c.quantity,priceDelta:c.price_delta_paise,
   })),
  })),
  stations:(kitchenResult.data??[]).map(k=>({
   stationId:k.station_id,stationName:(k.kitchen_stations as unknown as {name:string}|null)?.name??"",
   status:k.status,startedAt:k.started_at,readyAt:k.ready_at,
  })),
  history:(historyResult.data??[]).map(h=>({toStatus:h.to_status,actorName:h.actor_name,note:h.note,createdAt:h.created_at})),
 } as unknown as OrderView;
 const result=await summarizeOrder(view);
 const {error:updateError}=await supabase.from("orders").update({ai_summary:result.summary}).eq("id",id).eq("restaurant_id",t.restaurantId);
 if(updateError)throw new HttpError(400,"Could not save the order summary.");
 return result;
});
