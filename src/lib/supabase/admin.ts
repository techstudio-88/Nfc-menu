import "server-only";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { getSupabasePublicConfig } from "./env";

export function createAdminClient(){
 const {url}=getSupabasePublicConfig();
 const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!key)throw new Error("Supabase server administration is not configured.");
 return createSupabaseClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
}
