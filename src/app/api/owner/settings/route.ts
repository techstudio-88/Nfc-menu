import { body, handle, HttpError, isUuid } from "@/lib/api";
import { OWNER_ROLES, requireTenant } from "@/lib/auth";
import { getLimits } from "@/lib/crud";
import { createClient } from "@/lib/supabase/server";
import { onlineProviderReady } from "@/lib/payment-config";
import { configuredProvider } from "@/lib/ai";

export const dynamic = "force-dynamic";
const COLOR = /^#[0-9a-fA-F]{6}$/;

export const GET = handle(async () => {
  const t = await requireTenant(OWNER_ROLES);
  const supabase = await createClient();
  const [restaurantResult, settingsResult, subResult, plan] = await Promise.all([
    supabase.from("restaurants").select("*").eq("id", t.restaurantId).single(),
    supabase.from("restaurant_settings").select("*").eq("restaurant_id", t.restaurantId).maybeSingle(),
    supabase.from("subscriptions").select("*,subscription_plans(*)").eq("restaurant_id", t.restaurantId).maybeSingle(),
    getLimits(t.restaurantId),
  ]);
  if (restaurantResult.error) throw new HttpError(500, "Could not load restaurant settings.");
  const [branches, tables, items, employees] = await Promise.all([
    supabase.from("branches").select("id",{count:"exact",head:true}).eq("restaurant_id",t.restaurantId),
    supabase.from("tables").select("id",{count:"exact",head:true}).eq("restaurant_id",t.restaurantId),
    supabase.from("menu_items").select("id",{count:"exact",head:true}).eq("restaurant_id",t.restaurantId),
    supabase.from("employees").select("id",{count:"exact",head:true}).eq("restaurant_id",t.restaurantId),
  ]);
  const r = restaurantResult.data;
  const s = settingsResult.data;
  const settings = s ? {
    restaurantId:s.restaurant_id,currency:s.currency,timezone:s.timezone,taxRateBps:s.tax_rate_bps,
    taxLabel:s.tax_label,serviceChargeBps:s.service_charge_bps,feeCents:s.fee_paise,feeLabel:s.fee_label,
    autoDiscountBps:s.auto_discount_bps,paymentMethods:s.payment_methods,onlineProvider:s.online_provider,
    orderingEnabled:s.ordering_enabled,soundEnabled:s.sound_enabled,newOrderSound:s.new_order_sound,autoAccept:s.auto_accept,
  } : null;
  const subscription = subResult.data ? {
    id:subResult.data.id,restaurantId:subResult.data.restaurant_id,planId:subResult.data.plan_id,
    status:subResult.data.status,currentPeriodEnd:subResult.data.current_period_end,daysRemaining:subResult.data.current_period_end?Math.max(0,Math.ceil((new Date(subResult.data.current_period_end).getTime()-Date.now())/86400000)):null,
  } : null;
  return {
    restaurant: {
      id:r.id,name:r.name,slug:r.slug,tagline:r.tagline,status:r.status,
      logoAssetId:r.logo_asset_id,coverAssetId:r.cover_asset_id,primaryColor:r.primary_color,
      accentColor:r.accent_color,theme:r.theme,defaultLanguage:r.default_language,languages:r.languages,
    },
    settings,plan,subscription,role:t.role,
    usage:{branches:branches.count??0,tables:tables.count??0,items:items.count??0,employees:employees.count??0},
    integrations:{stripe:onlineProviderReady(),ai:configuredProvider()},
  };
});

export const PATCH = handle(async (req) => {
  const t = await requireTenant(OWNER_ROLES,{write:true});
  const b = await body<Record<string,unknown>>(req);
  const supabase = await createClient();
  const restaurant:Record<string,unknown>={};
  const settings:Record<string,unknown>={};
  const str=(v:unknown,max:number)=>String(v??"").trim().slice(0,max);

  if("name" in b){restaurant.name=str(b.name,160);if(!restaurant.name)throw new HttpError(400,"Name is required.");}
  if("tagline" in b)restaurant.tagline=str(b.tagline,120);
  if("primaryColor" in b){if(!COLOR.test(String(b.primaryColor)))throw new HttpError(400,"Invalid colour.");restaurant.primary_color=b.primaryColor;}
  if("accentColor" in b){if(!COLOR.test(String(b.accentColor)))throw new HttpError(400,"Invalid colour.");restaurant.accent_color=b.accentColor;}
  if("theme" in b){if(!["noir","ember","ivory"].includes(String(b.theme)))throw new HttpError(400,"Invalid theme.");restaurant.theme=b.theme;}
  if("languages" in b&&Array.isArray(b.languages)){
    const languages=(b.languages as unknown[]).map(String).filter(x=>["en","es","fr","hi","ar","de"].includes(x));
    if(!languages.length)throw new HttpError(400,"Select at least one language.");
    restaurant.languages=languages;
    restaurant.default_language=languages.includes(String(b.defaultLanguage))?b.defaultLanguage:languages[0];
  }
  for(const [input,column] of [["logoAssetId","logo_asset_id"],["coverAssetId","cover_asset_id"]] as const){
    if(input in b){
      if(b[input]===null)restaurant[column]=null;
      else{
        if(!isUuid(b[input]))throw new HttpError(400,"Invalid asset.");
        const {data}=await supabase.from("food_assets").select("id").eq("id",String(b[input])).eq("restaurant_id",t.restaurantId).maybeSingle();
        if(!data)throw new HttpError(400,"Asset not found.");
        restaurant[column]=b[input];
      }
    }
  }
  const intIn=(key:string,column:string,min:number,max:number)=>{
    if(key in b){const n=Math.round(Number(b[key]));if(!Number.isFinite(n)||n<min||n>max)throw new HttpError(400,`${key} is out of range.`);settings[column]=n;}
  };
  intIn("taxRateBps","tax_rate_bps",0,10000);
  intIn("serviceChargeBps","service_charge_bps",0,10000);
  intIn("feeCents","fee_paise",0,100000);
  intIn("autoDiscountBps","auto_discount_bps",0,9000);
  for(const [key,column] of [["taxLabel","tax_label"],["feeLabel","fee_label"],["currency","currency"],["timezone","timezone"],["newOrderSound","new_order_sound"],["onlineProvider","online_provider"]] as const)if(key in b)settings[column]=str(b[key],40);
  if("currency" in settings){settings.currency=String(settings.currency).toUpperCase();try{new Intl.NumberFormat("en",{style:"currency",currency:String(settings.currency)});}catch{throw new HttpError(400,"Unknown currency code.");}}
  if("timezone" in settings){try{new Intl.DateTimeFormat("en",{timeZone:String(settings.timezone)});}catch{throw new HttpError(400,"Unknown timezone.");}}
  if("new_order_sound" in settings&&!["chime","bell","pulse","none"].includes(String(settings.new_order_sound)))throw new HttpError(400,"Unknown sound.");
  for(const [key,column] of [["orderingEnabled","ordering_enabled"],["soundEnabled","sound_enabled"],["autoAccept","auto_accept"]] as const)if(key in b)settings[column]=Boolean(b[key]);
  if("paymentMethods" in b&&b.paymentMethods&&typeof b.paymentMethods==="object"){
    const p=b.paymentMethods as Record<string,unknown>;
    const methods={cash:!!p.cash,upi:!!(p.upi??p.online),card:!!(p.card??p.card_at_table)};
    if(!methods.cash&&!methods.upi&&!methods.card)throw new HttpError(400,"Enable at least one payment method.");
    settings.payment_methods=methods;
  }
  if(Object.keys(restaurant).length){
    const {error}=await supabase.from("restaurants").update(restaurant as never).eq("id",t.restaurantId);
    if(error)throw new HttpError(400,error.message);
  }
  if(Object.keys(settings).length){
    const {data,error}=await supabase.from("restaurant_settings").update(settings as never)
      .eq("restaurant_id",t.restaurantId).select("restaurant_id").maybeSingle();
    if(error)throw new HttpError(400,error.message);
    if(!data)throw new HttpError(404,"Restaurant settings were not initialized.");
  }
  return {ok:true};
});

export const POST = handle(async(req)=>{
  const t=await requireTenant(OWNER_ROLES,{write:true});
  const b=await body<{action?:string}>(req);
  if(b.action==="starter-menu"){
    const supabase=await createClient();
    const {data,error}=await supabase.rpc("seed_starter_menu",{p_restaurant_id:t.restaurantId});
    if(error)throw new HttpError(400,error.message);
    return (data??{ok:true}) as unknown as Record<string,unknown>;
  }
  throw new HttpError(400,"Unknown action.");
});
