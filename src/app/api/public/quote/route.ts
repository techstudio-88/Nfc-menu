import { body, handle, HttpError } from "@/lib/api";
import { createPublicClient } from "@/lib/supabase/server";
import { computeTotals, nowHHMM, resolveItem, withinSchedule, type GroupDTO, type Selection, type VariantDTO } from "@/lib/pricing";
import type { OrderInput } from "@/lib/order-types";

type MenuItemRow={
 id:string;name:string;description:string;base_price_paise:number;available_from:string|null;available_to:string|null;
 variants:{id:string;name:string;price_delta_paise:number;is_default:boolean;available:boolean}[];
 customization_groups:GroupDTO[];
};
export const POST=handle(async(req)=>{
 const b=await body<OrderInput&{slug:string}>(req);
 const slug=String(b.slug??"").trim().toLowerCase();
 if(!slug)throw new HttpError(400,"Restaurant slug is required.");
 if(!Array.isArray(b.items)||b.items.length<1||b.items.length>40)throw new HttpError(400,"Your cart is empty or too large.");
 const supabase=createPublicClient();
 const {data,error}=await supabase.rpc("get_public_menu",{p_slug:slug});
 if(error)throw new HttpError(500,"Could not load this restaurant menu.");
 if(!data)throw new HttpError(404,"Restaurant not found.");
 const payload=data as unknown as {
  restaurant:{id:string;slug:string};
  settings:{currency:string;timezone:string;tax_rate_bps:number;service_charge_bps:number;fee_paise:number;auto_discount_bps:number;ordering_enabled:boolean}|null;
  categories:{id:string;name:string;available_from:string|null;available_to:string|null;items:MenuItemRow[]}[];
 };
 const s=payload.settings;
 if(!s?.ordering_enabled)throw new HttpError(403,"Ordering is paused at the moment.");
 const now=nowHHMM(s?.timezone??"Asia/Kolkata");
 const itemMap=new Map<string,MenuItemRow&{categoryAvailable:boolean}>();
 for(const category of payload.categories){
  const categoryAvailable=withinSchedule(category.available_from,category.available_to,now);
  for(const item of category.items)itemMap.set(item.id,{...item,categoryAvailable});
 }
 const lines:{itemId:string;name:string;unitPrice:number;qty:number;lineTotal:number;errors:string[]}[]=[];
 const errors:string[]=[];
 for(const line of b.items){
  const item=itemMap.get(line.itemId),qty=Math.floor(Number(line.qty));
  if(!item){errors.push("An item in your cart is no longer on the menu.");continue;}
  if(!Number.isFinite(qty)||qty<1||qty>50){errors.push(item.name+": invalid quantity.");continue;}
  if(!item.categoryAvailable||!withinSchedule(item.available_from,item.available_to,now)){errors.push(item.name+" is currently unavailable.");continue;}
  const variants:VariantDTO[]=item.variants.map(v=>({id:v.id,name:v.name,priceDelta:v.price_delta_paise,isDefault:v.is_default,available:v.available}));
  const resolved=resolveItem({basePrice:item.base_price_paise,variants,groups:item.customization_groups},line.variantId??null,Array.isArray(line.selections)?line.selections as Selection[]:[]);
  lines.push({itemId:item.id,name:item.name,unitPrice:resolved.unitPrice,qty,lineTotal:resolved.unitPrice*qty,errors:resolved.errors});
  errors.push(...resolved.errors.map(e=>item.name+": "+e));
 }
 const subtotal=lines.reduce((n,l)=>n+l.lineTotal,0);
 let coupon:{kind:string;value:number;minSubtotal:number;code:string}|null=null;
 let couponError:string|null=null;
 const code=String(b.couponCode??"").trim().toUpperCase();
 if(code){
  const {data:couponResult,error:couponQueryError}=await supabase.rpc("quote_public_coupon",{p_slug:slug,p_code:code,p_subtotal:subtotal});
  if(couponQueryError)throw new HttpError(500,"Could not validate this coupon.");
  const result=couponResult as {error?:string;code?:string;kind?:string;value?:number;min_subtotal_paise?:number}|null;
  if(result?.error)couponError=result.error;
  else if(result?.code&&result.kind&&typeof result.value==="number")coupon={code:result.code,kind:result.kind,value:result.value,minSubtotal:result.min_subtotal_paise??0};
 }
 const totals=computeTotals(subtotal,{
  taxRateBps:s?.tax_rate_bps??0,serviceChargeBps:s?.service_charge_bps??0,
  feeCents:s?.fee_paise??0,autoDiscountBps:s?.auto_discount_bps??0,
 },coupon);
 return {lines,errors,totals,couponError,couponApplied:coupon?.code??null,currency:s?.currency??"INR"};
});
