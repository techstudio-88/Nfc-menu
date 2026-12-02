import { handle, HttpError } from "@/lib/api";
import { OWNER_ROLES, requireTenant } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const dynamic="force-dynamic";
const dateKey=(value:string|Date,tz:string)=>{
 const d=value instanceof Date?value:new Date(value);
 return new Intl.DateTimeFormat("en-CA",{timeZone:tz,year:"numeric",month:"2-digit",day:"2-digit"}).format(d);
};
const localHour=(value:string,tz:string)=>Number(new Intl.DateTimeFormat("en-GB",{timeZone:tz,hour:"2-digit",hourCycle:"h23"}).format(new Date(value)));

export const GET=handle(async(req)=>{
 const t=await requireTenant(OWNER_ROLES);
 const days=Math.min(90,Math.max(1,Number(req.nextUrl.searchParams.get("days")??7)||7));
 const supabase=await createClient();
 const {data:settingsRow,error:settingsError}=await supabase.from("restaurant_settings").select("*").eq("restaurant_id",t.restaurantId).maybeSingle();
 if(settingsError)throw new HttpError(500,"Could not load analytics settings.");
 const settings=settingsRow??{currency:"INR",timezone:"Asia/Kolkata"};
 const tz=settings.timezone||"Asia/Kolkata";
 const now=new Date();
 const todayKey=dateKey(now,tz);
 const from=new Date(now.getTime()-days*86400000).toISOString();
 const [ordersResult,branchesResult]=await Promise.all([
  supabase.from("orders").select("id,order_no,branch_id,table_code,status,total_paise,tax_paise,discount_paise,service_charge_paise,fees_paise,payment_status,created_at,customer_key").eq("restaurant_id",t.restaurantId).gte("created_at",from).order("created_at",{ascending:false}).limit(10000),
  supabase.from("branches").select("id,name").eq("restaurant_id",t.restaurantId),
 ]);
 if(ordersResult.error||branchesResult.error)throw new HttpError(500,"Could not load analytics.");
 const orders=ordersResult.data??[];
 const active=orders.filter(o=>o.status!=="cancelled");
 const ids=orders.map(o=>o.id);
 const [itemsResult,paymentsResult]=await Promise.all([
  ids.length?supabase.from("order_items").select("order_id,name_snapshot,quantity,line_total_paise,unit_cost_snapshot_paise").eq("restaurant_id",t.restaurantId).in("order_id",ids):Promise.resolve({data:[],error:null}),
  supabase.from("payment_records").select("id,order_id,method,provider,amount_paise,currency,status,created_at,paid_at").eq("restaurant_id",t.restaurantId).gte("created_at",from).order("created_at",{ascending:false}).limit(500),
 ]);
 if(itemsResult.error||paymentsResult.error)throw new HttpError(500,"Could not load sales detail.");
 const items=itemsResult.data??[],payments=paymentsResult.data??[];
 const todayOrders=active.filter(o=>dateKey(o.created_at,tz)===todayKey);
 const sum=(rows:typeof orders,key:"total_paise"|"tax_paise"|"discount_paise"|"service_charge_paise")=>rows.reduce((n,o)=>n+Number(o[key]??0),0);
 const todayRevenue=sum(todayOrders,"total_paise");
 const rangeRevenue=sum(active,"total_paise");
 const today={orders:todayOrders.length,revenue:todayRevenue,pending:todayOrders.filter(o=>["placed","accepted","preparing","ready","served"].includes(o.status)).length,completed:todayOrders.filter(o=>o.status==="completed").length,paid:sum(todayOrders.filter(o=>o.payment_status==="paid"),"total_paise"),avgOrder:todayOrders.length?Math.round(todayRevenue/todayOrders.length):0};
 const range={orders:active.length,revenue:rangeRevenue,tax:sum(active,"tax_paise"),discount:sum(active,"discount_paise"),service:sum(active,"service_charge_paise"),avgOrder:active.length?Math.round(rangeRevenue/active.length):0};
 const trendMap=new Map<string,{day:string;revenue:number;count:number}>();
 for(const o of active){const day=dateKey(o.created_at,tz);const row=trendMap.get(day)??{day,revenue:0,count:0};row.revenue+=o.total_paise;row.count++;trendMap.set(day,row);}
 const trend=[...trendMap.values()].sort((a,b)=>a.day.localeCompare(b.day));
 const popularMap=new Map<string,{name:string;qty:number;revenue:number}>();
 for(const i of items){const row=popularMap.get(i.name_snapshot)??{name:i.name_snapshot,qty:0,revenue:0};row.qty+=i.quantity;row.revenue+=i.line_total_paise;popularMap.set(i.name_snapshot,row);}
 const popular=[...popularMap.values()].sort((a,b)=>b.qty-a.qty).slice(0,8);
 const byMethodMap=new Map<string,{method:string;status:string;amount:number;n:number}>();
 for(const p of payments){const k=p.method+"|"+p.status;const row=byMethodMap.get(k)??{method:p.method,status:p.status,amount:0,n:0};row.amount+=p.amount_paise;row.n++;byMethodMap.set(k,row);}
 const orderById=new Map(orders.map(o=>[o.id,o]));
 const paymentsOut=payments.map(p=>({id:p.id,orderNo:orderById.get(p.order_id)?.order_no??0,tableCode:orderById.get(p.order_id)?.table_code??"",method:p.method,provider:p.provider,amount:p.amount_paise,currency:p.currency,status:p.status,createdAt:p.created_at,paidAt:p.paid_at}));
 const tableMap=new Map<string,{tableCode:string;orders:number;revenue:number}>();
 for(const o of active){const code=o.table_code||"Unassigned";const row=tableMap.get(code)??{tableCode:code,orders:0,revenue:0};row.orders++;row.revenue+=o.total_paise;tableMap.set(code,row);}
 const peakMap=new Map<number,{hour:number;orders:number;revenue:number}>();
 for(const o of active){const hour=localHour(o.created_at,tz);const row=peakMap.get(hour)??{hour,orders:0,revenue:0};row.orders++;row.revenue+=o.total_paise;peakMap.set(hour,row);}
 const branchNames=new Map((branchesResult.data??[]).map(b=>[b.id,b.name]));
 const branchMap=new Map<string,{branchId:string|null;branchName:string;orders:number;revenue:number}>();
 for(const o of active){const key=o.branch_id??"unassigned";const row=branchMap.get(key)??{branchId:o.branch_id,branchName:o.branch_id?branchNames.get(o.branch_id)??"Branch":"Unassigned",orders:0,revenue:0};row.orders++;row.revenue+=o.total_paise;branchMap.set(key,row);}
 const repeatMap=new Map<string,number>();
 for(const o of active){if(o.customer_key)repeatMap.set(o.customer_key,(repeatMap.get(o.customer_key)??0)+1);}
 const repeatRows=[...repeatMap.values()].filter(n=>n>=2);
 const foodCost=items.reduce((n,i)=>n+i.unit_cost_snapshot_paise*i.quantity,0);
 const sales=items.reduce((n,i)=>n+i.line_total_paise,0);
 const grossProfit=Math.max(0,sales-foodCost);
 return {
  currency:settings.currency??"INR",days,today,range,trend,popular,
  byMethod:[...byMethodMap.values()],payments:paymentsOut,
  tableRevenue:[...tableMap.values()].sort((a,b)=>b.revenue-a.revenue).slice(0,30),
  peakHours:[...peakMap.values()].sort((a,b)=>a.hour-b.hour),
  branchComparison:[...branchMap.values()].sort((a,b)=>b.revenue-a.revenue),
  repeatCustomers:{customers:repeatRows.length,orders:repeatRows.reduce((n,x)=>n+x,0)},
  costs:{foodCost,sales,grossProfit,marginPercent:sales>0?Math.round(grossProfit/sales*1000)/10:0,configured:foodCost>0},
 };
});
