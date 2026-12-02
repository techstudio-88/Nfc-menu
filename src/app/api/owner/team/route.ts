import { body, handle, HttpError } from "@/lib/api";
import { requireTenant } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

async function staffAction(action:string,restaurantId:string,payload:Record<string,unknown>={}) {
  const supabase=await createClient();
  const {data,error}=await supabase.functions.invoke("tapmenu-invite-staff",{
    body:{action,restaurantId,...payload},
  });
  if(error)throw new HttpError(400,error.message);
  if(data?.error)throw new HttpError(400,String(data.error));
  return data;
}

export const GET=handle(async()=>{
  const t=await requireTenant(["owner"]);
  return staffAction("list",t.restaurantId);
});

export const POST=handle(async(req)=>{
  const t=await requireTenant(["owner"],{write:true});
  const b=await body<Record<string,string>>(req);
  return staffAction("create",t.restaurantId,{name:b.name??"",username:b.username??"",password:b.password??"",role:b.role??"waiter"});
});

export const PATCH=handle(async(req)=>{
  const t=await requireTenant(["owner"],{write:true});
  const id=req.nextUrl.searchParams.get("id");
  if(!id)throw new HttpError(400,"Missing staff user id.");
  const b=await body<Record<string,unknown>>(req);
  return staffAction("update",t.restaurantId,{userId:id,...b});
});

export const DELETE=handle(async(req)=>{
  const t=await requireTenant(["owner"],{write:true});
  const id=req.nextUrl.searchParams.get("id");
  if(!id)throw new HttpError(400,"Missing staff user id.");
  return staffAction("delete",t.restaurantId,{userId:id});
});
