import { body, handle, HttpError } from "@/lib/api";
import { requirePlatformAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const GET=handle(async(req)=>{
  await requirePlatformAdmin();
  const supabase=await createClient();
  const view=req.nextUrl.searchParams.get("r")??"overview";
  const {data,error}=await supabase.functions.invoke("tapmenu-platform-admin",{body:{view}});
  if(error)throw new HttpError(502,error.message);
  if(data?.error)throw new HttpError(400,String(data.error));
  return data;
});

export const POST=handle(async(req)=>{
  await requirePlatformAdmin();
  const payload=await body<Record<string,unknown>>(req);
  if(payload.action==="reviewAccessRequest"&&payload.status==="approved"){
    payload.redirectTo=`${req.nextUrl.origin}/auth/confirm?next=/set-password`;
  }
  const supabase=await createClient();
  const {data,error}=await supabase.functions.invoke("tapmenu-platform-admin",{body:payload});
  if(error)throw new HttpError(502,error.message);
  if(data?.error)throw new HttpError(400,String(data.error));
  return data;
});
