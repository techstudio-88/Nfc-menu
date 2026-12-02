import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return json({error:"Method not allowed"},405);
 const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 const auth=req.headers.get("Authorization")??"";
 if(!url||!anon||!service||!auth.startsWith("Bearer "))return json({error:"Authentication unavailable"},401);
 const userClient=createClient(url,anon,{global:{headers:{Authorization:auth}},auth:{persistSession:false}});
 const {data:authData,error:authErr}=await userClient.auth.getUser();
 if(authErr||!authData.user||!authData.user.email_confirmed_at)return json({error:"Verified sign-in required"},401);
 const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 let b:Record<string,unknown>;try{b=await req.json()}catch{return json({error:"Invalid JSON"},400)}
 const restaurantId=String(b.restaurantId??"");
 if(!/^[0-9a-f-]{36}$/i.test(restaurantId))return json({error:"Invalid restaurant"},400);
 const {data:owner}=await admin.from("restaurant_members").select("role,is_active")
  .eq("restaurant_id",restaurantId).eq("user_id",authData.user.id).maybeSingle();
 if(!owner?.is_active||owner.role!=="owner")return json({error:"Only the active restaurant owner may manage staff"},403);
 const {data:restaurant}=await admin.from("restaurants").select("status,subscriptions(status,current_period_end)").eq("id",restaurantId).maybeSingle();
 const subscription=Array.isArray(restaurant?.subscriptions)?restaurant.subscriptions[0]:restaurant?.subscriptions;
 if(restaurant?.status!=="active"||!subscription||!["active","trialing"].includes(subscription.status)||!subscription.current_period_end||new Date(subscription.current_period_end).getTime()<=Date.now()){
  return json({error:"This restaurant is suspended or its subscription has expired. Contact the TapMenu platform administrator."},403);
 }
 const action=String(b.action??"");
 if(action==="list"){
  const {data:members,error}=await admin.from("restaurant_members").select("id,user_id,role,is_active,created_at")
   .eq("restaurant_id",restaurantId).order("created_at");
  if(error)return json({error:error.message},400);
  const {data:employees,error:employeeError}=await admin.from("employees").select("id,user_id,name,title,station_id,on_duty,active")
   .eq("restaurant_id",restaurantId);
  if(employeeError)return json({error:employeeError.message},400);
  const rows=[];
  for(const m of members??[]){
   const {data:user}=await admin.auth.admin.getUserById(m.user_id);
   const e=(employees??[]).find(x=>x.user_id===m.user_id);
   rows.push({memberId:m.id,userId:m.user_id,username:String(user.user?.user_metadata?.username??""),name:e?.name??String(user.user?.user_metadata?.display_name??""),role:m.role,active:m.is_active,employeeId:e?.id??null,onDuty:e?.on_duty??false,stationId:e?.station_id??null});
  }
  return json({rows});
 }
 const userId=String(b.userId??"");
 if(!/^[0-9a-f-]{36}$/i.test(userId))return json({error:"Invalid staff user"},400);
 const {data:member}=await admin.from("restaurant_members").select("id,role")
  .eq("restaurant_id",restaurantId).eq("user_id",userId).maybeSingle();
 if(!member)return json({error:"Staff member not found"},404);
 if(member.role==="owner")return json({error:"The owner account cannot be modified here"},403);
 if(action==="update"){
  const role=b.role===undefined?member.role:String(b.role);
  if(!["manager","kitchen","waiter","cashier"].includes(role))return json({error:"Invalid role"},400);
  if(typeof b.password==="string"&&b.password&&b.password.length<10)return json({error:"Password must be at least 10 characters"},400);
  let stationId: string|null|undefined;
  if(b.stationId!==undefined){
   stationId=String(b.stationId??"").trim()||null;
   if(stationId){
    if(!/^[0-9a-f-]{36}$/i.test(stationId))return json({error:"Invalid kitchen station"},400);
    const {data:station}=await admin.from("kitchen_stations").select("id").eq("id",stationId).eq("restaurant_id",restaurantId).maybeSingle();
    if(!station)return json({error:"Kitchen station does not belong to this restaurant"},400);
   }
  }
  if(typeof b.password==="string"&&b.password){
   const {error:pwError}=await admin.auth.admin.updateUserById(userId,{password:b.password});
   if(pwError)return json({error:pwError.message},400);
  }
  const employeeUpdate:Record<string,unknown>={title:role};
  if(b.active!==undefined)employeeUpdate.active=Boolean(b.active);
  if(b.onDuty!==undefined)employeeUpdate.on_duty=Boolean(b.onDuty);
  if(stationId!==undefined)employeeUpdate.station_id=stationId;
  const {data:employee,error:empError}=await admin.from("employees").update(employeeUpdate)
   .eq("restaurant_id",restaurantId).eq("user_id",userId).select("id").maybeSingle();
  if(empError)return json({error:empError.message},400);
  if(!employee)return json({error:"Employee profile not found"},404);
  const updates:Record<string,unknown>={role};
  if(b.active!==undefined)updates.is_active=Boolean(b.active);
  const {error}=await admin.from("restaurant_members").update(updates).eq("id",member.id);
  if(error)return json({error:error.message},400);
  await admin.from("platform_audit_logs").insert({actor_user_id:authData.user.id,restaurant_id:restaurantId,action:"staff.updated",target_type:"auth_user",target_id:userId,metadata:{role}});
  return json({ok:true});
 }
 if(action==="delete"){
  await admin.from("employees").delete().eq("restaurant_id",restaurantId).eq("user_id",userId);
  const {error}=await admin.from("restaurant_members").delete().eq("id",member.id);
  if(error)return json({error:error.message},400);
  const {count}=await admin.from("restaurant_members").select("id",{count:"exact",head:true}).eq("user_id",userId).eq("is_active",true);
  if((count??0)===0)await admin.auth.admin.deleteUser(userId);
  await admin.from("platform_audit_logs").insert({actor_user_id:authData.user.id,restaurant_id:restaurantId,action:"staff.removed",target_type:"auth_user",target_id:userId,metadata:{}});
  return json({ok:true});
 }
 if(action==="create"){
  const username=String(b.username??"").trim().toLowerCase(),name=String(b.name??"").trim().slice(0,120),password=String(b.password??""),role=String(b.role??"waiter");
  if(!/^[a-z0-9][a-z0-9._-]{2,29}$/.test(username)||name.length<2||password.length<10)return json({error:"Use a unique username (3-30 letters, numbers, dot, dash or underscore), name and password of at least 10 characters"},400);
  const email=username+"@accounts.tapmenu.invalid";
  if(!["manager","kitchen","waiter","cashier"].includes(role))return json({error:"Invalid staff role"},400);
  const {data:subscription}=await admin.from("subscriptions").select("subscription_plans(limits)").eq("restaurant_id",restaurantId).maybeSingle();
  const planData=subscription?.subscription_plans as {limits?:Record<string,number>}|null;
  const maxEmployees=Number(planData?.limits?.maxEmployees??0);
  const {count:employeeCount,error:countError}=await admin.from("employees").select("id",{count:"exact",head:true}).eq("restaurant_id",restaurantId);
  if(countError)return json({error:"Could not verify staff plan limit"},500);
  if(maxEmployees>0&&(employeeCount??0)>=maxEmployees)return json({error:`Your current plan allows up to ${maxEmployees} staff members. Upgrade the plan to add more.`},402);
  const {data:created,error:createError}=await admin.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{display_name:name,username}});
  if(createError||!created.user)return json({error:createError?.message?.toLowerCase().includes("already")?"That username is already taken.":createError?.message??"Could not create staff account"},400);
  const userId=created.user.id;
  const {error:registryError}=await admin.schema("tapmenu_private").from("login_usernames").insert({username,user_id:userId,restaurant_id:restaurantId,account_type:"staff"});
  if(registryError){await admin.auth.admin.deleteUser(userId);return json({error:registryError.code==="23505"?"That username is already taken.":registryError.message},409);}
  const {error:memberError}=await admin.from("restaurant_members").insert({restaurant_id:restaurantId,user_id:userId,role,is_active:true});
  if(memberError){await admin.auth.admin.deleteUser(userId);return json({error:memberError.message},400)}
  const {error:employeeError}=await admin.from("employees").insert({restaurant_id:restaurantId,user_id:userId,name,title:role,active:true,on_duty:true});
  if(employeeError){await admin.from("restaurant_members").delete().eq("restaurant_id",restaurantId).eq("user_id",userId);await admin.auth.admin.deleteUser(userId);return json({error:employeeError.message},400)}
  await admin.from("platform_audit_logs").insert({actor_user_id:authData.user.id,restaurant_id:restaurantId,action:"staff.created",target_type:"auth_user",target_id:userId,metadata:{username,role}});
  return json({ok:true,userId,username,role});
 }
 return json({error:"Unknown action"},400);
});