/* Tenant-scoped CRUD backed by Supabase PostgREST and database RLS. */
import { randomBytes } from "node:crypto";
import { HttpError, isUuid } from "@/lib/api";
import { createClient } from "@/lib/supabase/server";

type FT = "string" | "int" | "bool" | "json" | "uuid" | "hhmm" | "date";
type Field = { t: FT; req?: boolean; ref?: string; max?: number; min?: number; upper?: boolean; enum?: string[] };
type Resource = {
  table: string; fields: Record<string, Field>; order: string[];
  limit?: "maxBranches" | "maxTables" | "maxMenuItems" | "maxEmployees";
  readonly?: boolean; defaults?: () => Record<string, unknown>; filters?: string[];
};
const str = (req = false, max = 300): Field => ({ t: "string", req, max });
const int = (min?: number, max?: number): Field => ({ t: "int", min, max });
const bool: Field = { t: "bool" };
const uuid = (ref?: string, req = false): Field => ({ t: "uuid", ref, req });

export const RESOURCES: Record<string, Resource> = {
  inventory: { table: "inventory_items", fields: { name: str(true,120), unit: str(true,20), stock: int(0,100000000), lowStockAt: int(0,100000000), costPerUnit: int(0,100000000), active: bool }, order: ["name"] },
  stations: { table: "kitchen_stations", fields: { name: str(true,60), sort: int(0,999), active: bool }, order: ["sort","name"] },
  categories: { table: "menu_categories", fields: { name: str(true,80), description: str(false,300), translations:{t:"json"}, stationId:uuid("stations"), sort:int(0,9999), active:bool, availableFrom:{t:"hhmm"}, availableTo:{t:"hhmm"} }, order:["sort","name"] },
  items: { table:"menu_items", fields:{ categoryId:uuid("categories",true), name:str(true,100), description:str(false,600), translations:{t:"json"}, ingredients:{t:"json"}, basePrice:int(0,10000000), imageAssetId:uuid("assets"), imageUrl:str(false,500), modelAssetId:uuid("assets"), visual:{t:"string",enum:["pizza","burger","pasta","drink","dessert","generic"]}, stationId:uuid("stations"), available:bool, featured:bool, prepMinutes:int(1,240), availableFrom:{t:"hhmm"}, availableTo:{t:"hhmm"}, sort:int(0,9999) }, order:["sort","name"], limit:"maxMenuItems", filters:["categoryId"] },
  variants:{table:"menu_item_variants",fields:{itemId:uuid("items",true),name:str(true,60),priceDelta:int(-1000000,10000000),isDefault:bool,available:bool,sort:int(0,999)},order:["sort"],filters:["itemId"]},
  groups:{table:"customization_groups",fields:{name:str(true,80),kind:{t:"string",enum:["choice","add","remove"]},minSelect:int(0,50),maxSelect:int(0,50),allowQuantity:bool,maxQty:int(1,20),rule:{t:"json"},translations:{t:"json"},sort:int(0,999)},order:["sort","name"]},
  options:{table:"customization_options",fields:{groupId:uuid("groups",true),name:str(true,80),translations:{t:"json"},price:int(-1000000,10000000),priceBySize:{t:"json"},available:bool,isDefault:bool,layer:str(false,40),sort:int(0,999)},order:["sort"],filters:["groupId"]},
  itemgroups:{table:"menu_item_customization_groups",fields:{itemId:uuid("items",true),groupId:uuid("groups",true),sort:int(0,999)},order:["sort"],filters:["itemId","groupId"]},
  branches:{table:"branches",fields:{name:str(true,80),address:str(false,200),phone:str(false,40),active:bool},order:["created_at"],limit:"maxBranches"},
  tables:{table:"tables",fields:{branchId:uuid("branches",true),code:{t:"string",req:true,max:20,upper:true},label:str(false,60),seats:int(1,100),active:bool},order:["code"],limit:"maxTables"},
  cards:{table:"nfc_cards",fields:{tableId:uuid("tables"),label:str(false,60),active:bool},order:["created_at"],defaults:()=>({token:randomBytes(18).toString("base64url")})},
  coupons:{table:"coupons",fields:{code:{t:"string",req:true,max:30,upper:true},kind:{t:"string",enum:["percent","fixed"]},value:int(1,10000000),minSubtotal:int(0,10000000),maxUses:int(1,1000000),expiresAt:{t:"date"},active:bool},order:["created_at"]},
  feedback:{table:"customer_feedback",fields:{},order:["created_at"],readonly:true},
  support:{table:"support_requests",fields:{subject:str(true,120),message:str(true,2000)},order:["created_at"]},
  assets:{table:"food_assets",fields:{},order:["created_at"],readonly:true},
};
export const LIMIT_TABLES = { maxBranches:"branches", maxTables:"tables", maxMenuItems:"menu_items", maxEmployees:"employees" } as const;

const COLUMN_OVERRIDES: Record<string,string> = {
  basePrice:"base_price_paise", priceDelta:"price_delta_paise", price:"price_paise",
  priceBySize:"price_by_size", costPerUnit:"cost_per_unit_paise", lowStockAt:"low_stock_at",
  minSubtotal:"min_subtotal_paise",
};
const snake = (key:string) => COLUMN_OVERRIDES[key] ?? key.replace(/[A-Z]/g,(m)=>"_"+m.toLowerCase());
const camel = (key:string) => key.replace(/_([a-z])/g,(_,c:string)=>c.toUpperCase());
const toDb = (value:Record<string,unknown>) => Object.fromEntries(Object.entries(value).map(([k,v])=>[snake(k),v]));
const fromDb = (value:unknown):unknown => Array.isArray(value) ? value.map(fromDb) : value && typeof value==="object" ? Object.fromEntries(Object.entries(value).map(([k,v])=>[camel(k),fromDb(v)])) : value;

const refTable = (ref:string) => ({
  stations:"kitchen_stations", categories:"menu_categories", items:"menu_items", groups:"customization_groups",
  branches:"branches", tables:"tables", assets:"food_assets",
} as Record<string,string>)[ref];

export function resourceOr404(name:string) {
  const resource=RESOURCES[name];
  if(!resource) throw new HttpError(404,"Unknown resource.");
  return resource;
}

export async function getLimits(restaurantId:string): Promise<(Record<string,number|string> & {name:string}) | null> {
  const supabase=await createClient();
  const {data}=await supabase.from("subscriptions").select("subscription_plans(limits,name)").eq("restaurant_id",restaurantId).maybeSingle();
  const row=data as unknown as {subscription_plans:{limits:Record<string,number>;name:string}|null}|null;
  const plan: {limits:Record<string,number>;name:string}|null = row?.subscription_plans ?? null;
  if(!plan) return null;
  const limits:Record<string,number> = plan.limits;
  return { ...limits, name:plan.name };
}
export async function checkLimit(restaurantId:string,key:keyof typeof LIMIT_TABLES) {
  const plan=await getLimits(restaurantId);
  if(!plan) return;
  const max=Number((plan as Record<string,number|string>)[key] ?? 0);
  if(max<=0) return;
  const supabase=await createClient();
  const {count,error}=await supabase.from(LIMIT_TABLES[key]).select("id",{count:"exact",head:true}).eq("restaurant_id",restaurantId);
  if(error) throw new HttpError(500,"Could not verify your plan limits.");
  if((count ?? 0)>=max) throw new HttpError(402,`Your ${plan.name} plan allows up to ${max}. Upgrade your plan to add more.`);
}

async function coerce(restaurantId:string,f:Field,v:unknown,name:string):Promise<unknown> {
  if(f.t==="string") {
    let s=String(v ?? "").trim().slice(0,f.max ?? 500);
    if(f.upper) s=s.toUpperCase().replace(/\s+/g,"");
    if(f.req&&!s) throw new HttpError(400,`${name} is required.`);
    if(f.enum&&!f.enum.includes(s)) throw new HttpError(400,`${name} is invalid.`);
    return s===""&&!f.req&&name.toLowerCase().includes("url")?null:s;
  }
  if(f.t==="int") {
    if(v===null||v===""||v===undefined) return name==="maxUses"?null:0;
    const n=Math.round(Number(v));
    if(!Number.isFinite(n)) throw new HttpError(400,`${name} must be a number.`);
    if(f.min!==undefined&&n<f.min) throw new HttpError(400,`${name} must be at least ${f.min}.`);
    if(f.max!==undefined&&n>f.max) throw new HttpError(400,`${name} must be at most ${f.max}.`);
    return n;
  }
  if(f.t==="bool") return Boolean(v);
  if(f.t==="json") {
    if(v===null||v===undefined) return null;
    if(JSON.stringify(v).length>20000) throw new HttpError(400,`${name} is too large.`);
    return v;
  }
  if(f.t==="hhmm") {
    if(!v) return null;
    if(!/^\d{2}:\d{2}$/.test(String(v))) throw new HttpError(400,`${name} must be HH:MM.`);
    return String(v);
  }
  if(f.t==="date") {
    if(!v) return null;
    const d=new Date(String(v));
    if(isNaN(d.getTime())) throw new HttpError(400,`${name} is not a valid date.`);
    return d.toISOString();
  }
  if(v===null||v===""||v===undefined) {
    if(f.req) throw new HttpError(400,`${name} is required.`);
    return null;
  }
  if(!isUuid(v)) throw new HttpError(400,`${name} is invalid.`);
  if(f.ref) {
    const table=refTable(f.ref);
    if(!table) throw new HttpError(400,`${name} reference is invalid.`);
    const supabase=await createClient();
    const {data}=await supabase.from(table as never).select("id").eq("id",String(v)).eq("restaurant_id",restaurantId).maybeSingle();
    if(!data) throw new HttpError(400,`${name} does not belong to your restaurant.`);
  }
  return v;
}

export async function listRows(restaurantId:string,name:string,query:URLSearchParams) {
  const resource=resourceOr404(name);
  const supabase=await createClient();
  let q=supabase.from(resource.table as never).select("*").eq("restaurant_id",restaurantId);
  for(const field of resource.filters ?? []) {
    const value=query.get(field);
    if(value&&isUuid(value)) q=q.eq(snake(field),value);
  }
  for(const field of resource.order) q=q.order(field,{ascending:field!=="created_at"});
  const {data,error}=await q;
  if(error) throw new HttpError(500,"Could not load this restaurant resource.");
  if(name==="assets") return (data ?? []).map((row)=>fromDb(row));
  return fromDb(data ?? []);
}

async function buildData(restaurantId:string,resource:Resource,data:Record<string,unknown>,partial:boolean) {
  const out:Record<string,unknown>={};
  for(const [key,field] of Object.entries(resource.fields)) {
    if(!(key in data)) { if(!partial&&field.req) throw new HttpError(400,`${key} is required.`); continue; }
    out[key]=await coerce(restaurantId,field,data[key],key);
  }
  return out;
}
export async function createRow(restaurantId:string,name:string,data:Record<string,unknown>) {
  const resource=resourceOr404(name);
  if(resource.readonly) throw new HttpError(405,"Read-only resource.");
  if(resource.limit) await checkLimit(restaurantId,resource.limit);
  const values={...(await buildData(restaurantId,resource,data,false)),...(resource.defaults?.() ?? {}),restaurantId};
  const supabase=await createClient();
  const {data:row,error}=await supabase.from(resource.table as never).insert(toDb(values) as never).select("*").single();
  if(error) throw new HttpError(400,error.message);
  return fromDb(row);
}
export async function updateRow(restaurantId:string,name:string,id:string,data:Record<string,unknown>) {
  const resource=resourceOr404(name);
  if(resource.readonly) throw new HttpError(405,"Read-only resource.");
  if(!isUuid(id)) throw new HttpError(400,"Invalid id.");
  const values=await buildData(restaurantId,resource,data,true);
  if(!Object.keys(values).length) throw new HttpError(400,"Nothing to update.");
  const supabase=await createClient();
  const {data:row,error}=await supabase.from(resource.table as never).update(toDb(values) as never).eq("id",id).eq("restaurant_id",restaurantId).select("*").maybeSingle();
  if(error) throw new HttpError(400,error.message);
  if(!row) throw new HttpError(404,"Not found.");
  return fromDb(row);
}
export async function deleteRow(restaurantId:string,name:string,id:string) {
  const resource=resourceOr404(name);
  if(resource.readonly&&name!=="assets") throw new HttpError(405,"Read-only resource.");
  if(!isUuid(id)) throw new HttpError(400,"Invalid id.");
  const supabase=await createClient();
  const {data,error}=await supabase.from(resource.table as never).delete().eq("id",id).eq("restaurant_id",restaurantId).select("id").maybeSingle();
  if(error) throw new HttpError(400,error.message);
  if(!data) throw new HttpError(404,"Not found.");
  return {ok:true};
}
