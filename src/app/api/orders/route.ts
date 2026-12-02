import { handle, HttpError } from "@/lib/api";
import { ALL_STAFF, requireTenant } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const dynamic="force-dynamic";

export const GET=handle(async(req)=>{
 const t=await requireTenant(ALL_STAFF);
 const sp=req.nextUrl.searchParams;
 const view=sp.get("view")??"active";
 const statuses=view==="active"?["placed","accepted","preparing","ready","served"]:view==="history"?["completed","cancelled"]:null;
 const days=Math.min(90,Number(sp.get("days")??30)||30);
 const limit=Math.min(300,Number(sp.get("limit")??150)||150);
 const supabase=await createClient();
 let query=supabase.from("orders").select("*").eq("restaurant_id",t.restaurantId).order("created_at",{ascending:false}).limit(limit);
 if(statuses)query=query.in("status",statuses);
 if(view!=="active")query=query.gte("created_at",new Date(Date.now()-days*864e5).toISOString());
 const {data:orders,error}=await query;
 if(error)throw new HttpError(500,"Could not load orders.");
 const ids=(orders??[]).map(o=>o.id);
 const [itemsResult,kitchenResult,historyResult,assignResult,stationsResult,employeesResult,meResult]=await Promise.all([
  ids.length?supabase.from("order_items").select("*").in("order_id",ids):Promise.resolve({data:[],error:null}),
  ids.length?supabase.from("kitchen_order_items").select("*").in("order_id",ids):Promise.resolve({data:[],error:null}),
  ids.length?supabase.from("order_status_history").select("*").in("order_id",ids).order("created_at"):Promise.resolve({data:[],error:null}),
  ids.length?supabase.from("employee_assignments").select("*").in("order_id",ids):Promise.resolve({data:[],error:null}),
  supabase.from("kitchen_stations").select("*").eq("restaurant_id",t.restaurantId).eq("active",true).order("sort"),
  t.role==="kitchen"?Promise.resolve({data:[],error:null}):supabase.from("employees").select("*").eq("restaurant_id",t.restaurantId).eq("active",true).order("name"),
  t.employeeId?supabase.from("employees").select("id,station_id,on_duty").eq("id",t.employeeId).maybeSingle():Promise.resolve({data:null,error:null}),
 ]);
 if(itemsResult.error||kitchenResult.error||historyResult.error||assignResult.error||stationsResult.error||employeesResult.error)throw new HttpError(500,"Could not load the restaurant order board.");
 const orderItems=itemsResult.data??[],kitchen=kitchenResult.data??[],history=historyResult.data??[],assignments=assignResult.data??[];
 const itemIds=orderItems.map(i=>i.id);
 const customResult=itemIds.length?await supabase.from("order_item_customizations").select("*").in("order_item_id",itemIds):{data:[],error:null};
 if(customResult.error)throw new HttpError(500,"Could not load order customizations.");
 const custom=customResult.data??[];
 const stationById=new Map((stationsResult.data??[]).map(s=>[s.id,s]));
 const employeeById=new Map((employeesResult.data??[]).map(e=>[e.id,e]));
 const ordersOut=(orders??[]).map(o=>{
  const lines=orderItems.filter(i=>i.order_id===o.id);
  const kitchenRows=kitchen.filter(k=>k.order_id===o.id);
  const assignment=assignments.find(a=>a.order_id===o.id);
  const employee=assignment?employeeById.get(assignment.employee_id):null;
  return {
   id:o.id,orderNo:o.order_no,status:o.status,tableCode:o.table_code,subtotal:o.subtotal_paise,
   discount:o.discount_paise,tax:o.tax_paise,serviceCharge:o.service_charge_paise,fees:o.fees_paise,
   total:o.total_paise,currency:o.currency,paymentMethod:o.payment_method,paymentStatus:o.payment_status,
   couponCode:o.coupon_code,notes:o.notes,aiSummary:o.ai_summary,priority:o.priority,publicToken:o.public_token,
   createdAt:o.created_at,updatedAt:o.updated_at,assignedEmployeeId:employee?.id??null,assignedEmployeeName:employee?.name??null,
   items:lines.map(i=>({
    id:i.id,name:i.name_snapshot,variantName:i.variant_name_snapshot,quantity:i.quantity,
    unitPrice:i.unit_price_paise,lineTotal:i.line_total_paise,instructions:i.instructions,stationId:i.station_id,stationName:i.station_name,
    customizations:custom.filter(c=>c.order_item_id===i.id).map(c=>({groupName:c.group_name,optionName:c.option_name,action:c.action,quantity:c.quantity,priceDelta:c.price_delta_paise})),
   })),
   stations:kitchenRows.map(k=>({stationId:k.station_id,stationName:stationById.get(k.station_id)?.name??"",status:k.status,startedAt:k.started_at,readyAt:k.ready_at})),
   history:history.filter(h=>h.order_id===o.id).map(h=>({toStatus:h.to_status,actorName:h.actor_name,note:h.note,createdAt:h.created_at})),
  };
 });
 let filtered=ordersOut;
 if(sp.get("mine")==="1"&&t.employeeId)filtered=filtered.filter(o=>o.assignedEmployeeId===t.employeeId);
 return {
  orders:filtered,
  stations:(stationsResult.data??[]).map(s=>({id:s.id,restaurantId:s.restaurant_id,name:s.name,sort:s.sort,active:s.active,createdAt:s.created_at})),
  employees:(employeesResult.data??[]).map(e=>({id:e.id,restaurantId:e.restaurant_id,userId:e.user_id,name:e.name,title:e.title,stationId:e.station_id,onDuty:e.on_duty,active:e.active})),
  me:meResult.data?{id:meResult.data.id,stationId:meResult.data.station_id,onDuty:meResult.data.on_duty}:null,
  role:t.role,restaurantName:t.restaurant.name,
 };
});
