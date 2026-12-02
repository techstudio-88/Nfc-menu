import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
const slugify=(s:string)=>s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,60);
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return json({error:"Method not allowed"},405);
 const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),auth=req.headers.get("Authorization")??"";
 if(!url||!anon||!service||!auth.startsWith("Bearer "))return json({error:"Authentication unavailable"},401);
 const user=createClient(url,anon,{global:{headers:{Authorization:auth}},auth:{persistSession:false}});
 const {data:authData,error:authErr}=await user.auth.getUser();
 if(authErr||!authData.user||!authData.user.email_confirmed_at)return json({error:"Verified sign-in required"},401);
 const {data:context,error:ctxErr}=await user.rpc("get_my_tapmenu_context");
 if(ctxErr||!(context as any)?.is_platform_admin)return json({error:"Platform administrator access required"},403);
 const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 let b:Record<string,unknown>;try{b=await req.json()}catch{return json({error:"Invalid JSON"},400)}
 const view=String(b.view??"overview"),action=String(b.action??"");
 if(action){
  if(action==="createRestaurant"){
   const name=String(b.restaurantName??"").trim().slice(0,160),ownerName=String(b.ownerName??"").trim().slice(0,120),username=String(b.username??"").trim().toLowerCase(),password=String(b.password??""),slug=slugify(String(b.slug??b.restaurantName??"")),planId=String(b.planId??""),days=Math.max(1,Math.min(3650,Number(b.durationDays)||30));
   if(name.length<2||ownerName.length<2||!/^[a-z0-9][a-z0-9._-]{2,29}$/.test(username)||password.length<10||password.length>128||!/^[0-9a-f-]{36}$/i.test(planId))return json({error:"Enter restaurant, owner, username, password (10+ chars), and plan"},400);
   const {data:plan}=await admin.from("subscription_plans").select("id").eq("id",planId).eq("is_active",true).maybeSingle();if(!plan)return json({error:"Active plan not found"},400);
   const email=username+"@accounts.tapmenu.invalid";const {data:created,error:createError}=await admin.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{display_name:ownerName,username}});if(createError||!created.user)return json({error:createError?.message?.toLowerCase().includes("already")?"That username is already taken.":createError?.message??"Could not create owner"},409);
   const ownerId=created.user.id;const {error:registryError}=await admin.schema("tapmenu_private").from("login_usernames").insert({username,user_id:ownerId,account_type:"owner"});if(registryError){await admin.auth.admin.deleteUser(ownerId);return json({error:registryError.code==="23505"?"Username already taken":registryError.message},409);}
   const cleanup=async()=>{await admin.from("restaurants").delete().eq("primary_owner_user_id",ownerId);await admin.auth.admin.deleteUser(ownerId)};
   const {data:restaurant,error:re}=await admin.from("restaurants").insert({name,slug,status:"active",primary_owner_user_id:ownerId,legal_name:name,plan_id:planId}).select("id,slug,name").single();if(re||!restaurant){await cleanup();return json({error:re?.message??"Restaurant creation failed"},400);}const {error:registryLinkError}=await admin.schema("tapmenu_private").from("login_usernames").update({restaurant_id:restaurant.id}).eq("user_id",ownerId);if(registryLinkError){await cleanup();return json({error:"Could not link owner username to restaurant"},500);}
   const {error:me}=await admin.from("restaurant_members").insert({restaurant_id:restaurant.id,user_id:ownerId,role:"owner",is_active:true});if(me){await cleanup();return json({error:me.message},400);}
   const {error:se}=await admin.from("restaurant_settings").insert({restaurant_id:restaurant.id,settings:{},currency:"INR",timezone:"Asia/Kolkata"});if(se){await cleanup();return json({error:se.message},400);}
   const {error:su}=await admin.from("subscriptions").insert({restaurant_id:restaurant.id,plan_id:planId,status:"active",starts_at:new Date().toISOString(),current_period_end:new Date(Date.now()+days*86400000).toISOString()});if(su){await cleanup();return json({error:su.message},400);}
   const {data:station,error:st}=await admin.from("kitchen_stations").insert({restaurant_id:restaurant.id,name:"Kitchen"}).select("id").single();if(st||!station){await cleanup();return json({error:st?.message??"Kitchen setup failed"},400);}
   const {error:cat}=await admin.from("menu_categories").insert({restaurant_id:restaurant.id,name:"Menu",station_id:station.id});if(cat){await cleanup();return json({error:cat.message},400);}
   const {error:au}=await admin.from("platform_audit_logs").insert({actor_user_id:authData.user.id,restaurant_id:restaurant.id,action:"restaurant.created",target_type:"restaurant",target_id:restaurant.id,metadata:{owner_username:username,plan_id:planId,duration_days:days}});if(au){await cleanup();return json({error:"Audit write failed"},500);}
   return json({ok:true,restaurantId:restaurant.id,restaurantSlug:restaurant.slug,ownerUsername:username,subscriptionEndsAt:new Date(Date.now()+days*86400000).toISOString()});
  }
  if(action==="reviewAccessRequest"){
   const id=String(b.id??"");const status=String(b.status??"");
   if(status==="approved")return json({error:"Use Create restaurant to assign a unique owner username, password and subscription. Email-based onboarding is disabled."},400);
   const {data:request,error}=await admin.from("workspace_access_requests").select("*").eq("id",id).maybeSingle();
   if(error||!request)return json({error:"Access request not found"},404);
   if(request.status!=="pending")return json({error:"Request already reviewed"},409);
   if(status==="rejected"){
    const {error:e}=await admin.from("workspace_access_requests").update({status:"rejected",admin_note:String(b.adminNote??"").slice(0,1000),reviewed_at:new Date().toISOString()}).eq("id",id);
    if(e)return json({error:e.message},400);return json({ok:true});
   }
   if(status!=="approved")return json({error:"Choose approve or reject"},400);
   const ownerEmail=String(request.email).trim().toLowerCase();
   const inviteOptions:{data:Record<string,string>;redirectTo?:string}={data:{display_name:request.name}};
   const redirectTo=String(b.redirectTo??"");
   if(redirectTo){
    let target:URL;
    try{target=new URL(redirectTo);}catch{return json({error:"Invalid owner invitation redirect"},400);}
    const trustedHost=target.hostname==="nfc-menu-studiofreelance88-7527.vercel.app"
      ||target.hostname.endsWith("-studiofreelance88-7527.vercel.app")
      ||target.hostname==="localhost";
    if((target.protocol!=="https:"&&target.hostname!=="localhost")||!trustedHost
      ||target.pathname!=="/auth/confirm"||target.searchParams.get("next")!=="/set-password"){
     return json({error:"Owner invitation redirect is not allowed"},400);
    }
    inviteOptions.redirectTo=target.toString();
   }
   const {data:invite,error:inviteError}=await admin.auth.admin.inviteUserByEmail(ownerEmail,inviteOptions);
   if(inviteError||!invite.user)return json({error:inviteError?.message??"Could not invite owner"},400);
   const ownerId=invite.user.id;
   const name=String(request.restaurant_name).trim().slice(0,160);
   const slug=slugify(String(b.slug??name));
   if(!slug)return json({error:"Invalid restaurant slug"},400);
   const {data:trialPlan,error:trialPlanError}=await admin.from("subscription_plans").select("id").eq("code","trial").eq("is_active",true).maybeSingle();
   if(trialPlanError||!trialPlan){await admin.auth.admin.deleteUser(ownerId);return json({error:"The active Trial plan is not configured"},503);}
   const {data:restaurant,error:createError}=await admin.from("restaurants").insert({
    name,slug,status:"active",primary_owner_user_id:ownerId,legal_name:name,plan_id:trialPlan.id,
   }).select("id,slug,name").single();
   if(createError||!restaurant){await admin.auth.admin.deleteUser(ownerId);return json({error:createError?.message??"Restaurant creation failed"},400);}
   const {error:memberError}=await admin.from("restaurant_members").insert({restaurant_id:restaurant.id,user_id:ownerId,role:"owner",is_active:true});
   if(memberError){await admin.from("restaurants").delete().eq("id",restaurant.id);await admin.auth.admin.deleteUser(ownerId);return json({error:memberError.message},400);}
   const {error:settingsError}=await admin.from("restaurant_settings").insert({restaurant_id:restaurant.id,settings:{},currency:"INR",timezone:"Asia/Kolkata"});
   if(settingsError){await admin.from("restaurants").delete().eq("id",restaurant.id);await admin.auth.admin.deleteUser(ownerId);return json({error:settingsError.message},400);}
   const {error:subscriptionError}=await admin.from("subscriptions").insert({
    restaurant_id:restaurant.id,plan_id:trialPlan.id,status:"trialing",
    starts_at:new Date().toISOString(),current_period_end:new Date(Date.now()+14*86400000).toISOString(),
   });
   if(subscriptionError){await admin.from("restaurants").delete().eq("id",restaurant.id);await admin.auth.admin.deleteUser(ownerId);return json({error:subscriptionError.message},400);}
   const cleanup=async()=>{
    await admin.from("restaurants").delete().eq("id",restaurant.id);
    await admin.auth.admin.deleteUser(ownerId);
   };
   const {data:station,error:stationError}=await admin.from("kitchen_stations").insert({restaurant_id:restaurant.id,name:"Kitchen"}).select("id").single();
   if(stationError||!station){await cleanup();return json({error:stationError?.message??"Could not create kitchen station"},400);}
   const {data:cat,error:categoryError}=await admin.from("menu_categories").insert({restaurant_id:restaurant.id,name:"Menu",station_id:station.id}).select("id").single();
   if(categoryError||!cat){await cleanup();return json({error:categoryError?.message??"Could not create starter menu"},400);}
   const {error:menuError}=await admin.from("menu_items").insert([{restaurant_id:restaurant.id,category_id:cat.id,name:"Sample Paneer Dish",description:"Replace this sample with your menu",base_price_paise:19900,station_id:station.id}]);
   if(menuError){await cleanup();return json({error:menuError.message},400);}
   const {error:auditError}=await admin.from("platform_audit_logs").insert({actor_user_id:authData.user.id,restaurant_id:restaurant.id,action:"restaurant.created",target_type:"restaurant",target_id:restaurant.id,metadata:{owner_email:ownerEmail,source_request:id}});
   if(auditError){await cleanup();return json({error:"Could not write restaurant audit record"},500);}
   const {error:requestUpdateError}=await admin.from("workspace_access_requests").update({status:"approved",admin_note:String(b.adminNote??"").slice(0,1000),reviewed_at:new Date().toISOString()}).eq("id",id);
   if(requestUpdateError){
    await admin.from("platform_audit_logs").delete().eq("restaurant_id",restaurant.id).eq("action","restaurant.created").eq("target_id",restaurant.id);
    await cleanup();
    return json({error:"Restaurant was rolled back because the access request could not be finalized"},500);
   }
   return json({ok:true,email:ownerEmail,restaurantSlug:restaurant.slug});
  }
  if(action==="setStatus"){
   const id=String(b.restaurantId??""),status=String(b.status??"");
   if(!/^[0-9a-f-]{36}$/i.test(id)||!["active","suspended","cancelled"].includes(status))return json({error:"Invalid request"},400);
   const {error}=await admin.from("restaurants").update({status}).eq("id",id);
   if(error)return json({error:error.message},400);
   await admin.from("platform_audit_logs").insert({actor_user_id:authData.user.id,restaurant_id:id,action:"restaurant.status_changed",target_type:"restaurant",target_id:id,metadata:{status}});
   return json({ok:true});
  }
  if(action==="setPlan"){
   const rid=String(b.restaurantId??""),planId=String(b.planId??""),status=["trialing","active","past_due","cancelled"].includes(String(b.status))?String(b.status):"active";
   if(!/^[0-9a-f-]{36}$/i.test(rid)||!/^[0-9a-f-]{36}$/i.test(planId))return json({error:"Invalid plan assignment"},400);
   const {data:plan}=await admin.from("subscription_plans").select("id").eq("id",planId).eq("is_active",true).maybeSingle();
   if(!plan)return json({error:"Active subscription plan not found"},404);
   const durationProvided=b.durationDays!==undefined&&b.durationDays!==null&&String(b.durationDays)!=="";
   const durationDays=durationProvided?Number(b.durationDays):null;
   if(durationProvided&&(!Number.isInteger(durationDays)||Number(durationDays)<1||Number(durationDays)>3650))return json({error:"Subscription duration must be 1 to 3650 days"},400);
   const {data:existingSubscription}=await admin.from("subscriptions").select("current_period_end").eq("restaurant_id",rid).maybeSingle();
   const currentPeriodEnd=durationProvided?new Date(Date.now()+Number(durationDays)*86400000).toISOString():existingSubscription?.current_period_end??null;
   const {error}=await admin.from("subscriptions").upsert({restaurant_id:rid,plan_id:planId,status,current_period_end:currentPeriodEnd},{onConflict:"restaurant_id"});
   if(error)return json({error:error.message},400);
   const {error:restaurantError}=await admin.from("restaurants").update({plan_id:planId}).eq("id",rid);
   if(restaurantError)return json({error:restaurantError.message},400);
   await admin.from("platform_audit_logs").insert({actor_user_id:authData.user.id,restaurant_id:rid,action:"subscription.updated",target_type:"subscription",target_id:rid,metadata:{plan_id:planId,status,duration_days:durationDays}});
   return json({ok:true,periodEnd:currentPeriodEnd});
  }
  if(action==="savePlan"){
   const id=String(b.id??"");
   const limits={maxBranches:Math.max(1,Number(b.maxBranches)||1),maxTables:Math.max(1,Number(b.maxTables)||1),maxMenuItems:Math.max(1,Number(b.maxMenuItems)||1),maxEmployees:Math.max(1,Number(b.maxEmployees)||1)};
   const values={code:String(b.code??"").trim().toLowerCase(),name:String(b.name??"").trim(),price_paise:Math.max(0,Math.round(Number(b.priceCents)||0)),billing_interval:"monthly",limits,features:[],is_active:b.active!==false};
   if(!values.code||!values.name)return json({error:"Code and name required"},400);
   const result=/^[0-9a-f-]{36}$/i.test(id)?await admin.from("subscription_plans").update(values).eq("id",id):await admin.from("subscription_plans").insert(values);
   if(result.error)return json({error:result.error.message},400);return json({ok:true});
  }
  if(action==="replySupport"){
   const {error}=await admin.from("support_requests").update({reply:String(b.reply??"").slice(0,2000),status:["answered","closed","open"].includes(String(b.status))?String(b.status):"answered"}).eq("id",String(b.id??""));
   if(error)return json({error:error.message},400);return json({ok:true});
  }
  if(action==="setConfig"){
   const key=String(b.key??"").slice(0,60);if(!key)return json({error:"Key required"},400);
   const {error}=await admin.from("platform_config").upsert({key,value:b.value??"",updated_at:new Date().toISOString(),updated_by:authData.user.id},{onConflict:"key"});
   if(error)return json({error:error.message},400);return json({ok:true});
  }
  return json({error:"Unknown admin action"},400);
 }
 if(view==="plans"){
  const {data,error}=await admin.from("subscription_plans").select("*").order("price_paise");
  if(error)return json({error:error.message},400);
  return json({rows:(data??[]).map(p=>({id:p.id,code:p.code,name:p.name,priceCents:p.price_paise,maxBranches:p.limits?.maxBranches??1,maxTables:p.limits?.maxTables??10,maxMenuItems:p.limits?.maxMenuItems??50,maxEmployees:p.limits?.maxEmployees??5,active:p.is_active,features:p.features,interval:p.billing_interval}))});
 }
 if(view==="accessRequests"){const {data,error}=await admin.from("workspace_access_requests").select("*").order("created_at",{ascending:false}).limit(200);if(error)return json({error:error.message},400);return json({rows:(data??[]).map(x=>({id:x.id,name:x.name,restaurantName:x.restaurant_name,email:x.email,phone:x.phone,city:x.city,message:x.message,status:x.status,adminNote:x.admin_note,createdAt:x.created_at}))});}
 if(view==="restaurants"){
  const {data,error}=await admin.from("restaurants").select("*,subscriptions(*,subscription_plans(*)),restaurant_members(user_id,role,is_active)").order("created_at",{ascending:false});
  if(error)return json({error:error.message},400);
  const rows=[];
  for(const r of data??[]){
   const owner=(r.restaurant_members??[]).find((m:any)=>m.role==="owner"&&m.is_active);
   const ownerUser=owner?await admin.auth.admin.getUserById(owner.user_id):null;
   const [branches,tables,items,employees,orders]=await Promise.all([
    admin.from("branches").select("id",{count:"exact",head:true}).eq("restaurant_id",r.id),
    admin.from("tables").select("id",{count:"exact",head:true}).eq("restaurant_id",r.id),
    admin.from("menu_items").select("id",{count:"exact",head:true}).eq("restaurant_id",r.id),
    admin.from("employees").select("id",{count:"exact",head:true}).eq("restaurant_id",r.id),
    admin.from("orders").select("total_paise,payment_status",{count:"exact"}).eq("restaurant_id",r.id).gte("created_at",new Date(Date.now()-30*86400000).toISOString()).limit(10000),
   ]);
   const subscription=Array.isArray(r.subscriptions)?r.subscriptions[0]:r.subscriptions;rows.push({id:r.id,name:r.name,slug:r.slug,status:r.status,createdAt:r.created_at,planId:subscription?.plan_id??null,planName:subscription?.subscription_plans?.name??null,subStatus:subscription?.current_period_end&&new Date(subscription.current_period_end).getTime()<=Date.now()?"expired":subscription?.status??null,periodEnd:subscription?.current_period_end??null,branches:branches.count??0,tables:tables.count??0,items:items.count??0,employees:employees.count??0,orders30:orders.count??(orders.data??[]).length,revenue30:(orders.data??[]).filter(o=>o.payment_status==="paid").reduce((sum,o)=>sum+o.total_paise,0),owner:String(ownerUser?.data.user?.user_metadata?.username??ownerUser?.data.user?.email??"")});
  }
  return json({rows});
 }
 if(view==="support"){
  const {data,error}=await admin.from("support_requests").select("*,restaurants(name)").order("created_at",{ascending:false}).limit(100);
  if(error)return json({error:error.message},400);return json({rows:(data??[]).map(x=>({...x,restaurant:x.restaurants?.name??""}))});
 }
 if(view==="payments"){
  const {data,error}=await admin.from("payment_records").select("*,orders(order_no),restaurants(name)").order("created_at",{ascending:false}).limit(200);
  if(error)return json({error:error.message},400);return json({rows:(data??[]).map(x=>({id:x.id,restaurant:x.restaurants?.name??"",orderNo:x.orders?.order_no??0,method:x.method,provider:x.provider,amount:x.amount_paise,currency:x.currency,status:x.status,createdAt:x.created_at}))});
 }
 if(view==="config"){
  const {data,error}=await admin.from("platform_config").select("*");if(error)return json({error:error.message},400);return json({rows:data??[]});
 }
 if(view==="overview"){
  const [restaurants,orders,subscriptions,support]=await Promise.all([
   admin.from("restaurants").select("id,status,created_at",{count:"exact"}),
   admin.from("orders").select("id,status,total_paise,payment_status,created_at",{count:"exact"}),
   admin.from("subscriptions").select("id,status,subscription_plans(price_paise)"),
   admin.from("support_requests").select("id,status",{count:"exact"}),
  ]);
  const rest=restaurants.data??[],ord=orders.data??[],subs=subscriptions.data??[],sup=support.data??[];
  const days=(rows:any[],field:string,n:number)=>{const map=new Map<string,number>();for(const row of rows){const day=String(row[field]).slice(0,10);map.set(day,(map.get(day)??0)+1)}return [...map].map(([day,count])=>({day,n:count})).sort((a,b)=>a.day.localeCompare(b.day))};
  return json({restaurants:{total:restaurants.count??rest.length,active:rest.filter(x=>x.status==="active").length,suspended:rest.filter(x=>x.status==="suspended").length},orders:{orders:ord.filter(x=>x.status!=="cancelled").length,gmv:ord.filter(x=>x.payment_status==="paid").reduce((s,x)=>s+x.total_paise,0)},subscriptions:{mrr:subs.filter(x=>x.status==="active").reduce((s,x)=>s+(x.subscription_plans?.price_paise??0),0),trialing:subs.filter(x=>x.status==="trialing").length,active:subs.filter(x=>x.status==="active").length},signups:days(rest,"created_at",30),ordersTrend:days(ord,"created_at",14),openSupport:sup.filter(x=>x.status==="open").length});
 }
 return json({error:"Unknown view"},400);
});