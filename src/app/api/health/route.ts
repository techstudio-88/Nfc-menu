import { createClient } from "@/lib/supabase/server";
export const dynamic="force-dynamic";
export async function GET(){
 try{
  const supabase=await createClient();
  const {error}=await supabase.rpc("get_public_menu",{p_slug:"__tapmenu_health_probe__"});
  if(error)throw error;
  return Response.json({ok:true,backend:"supabase"});
 }catch{
  return Response.json({ok:false,backend:"supabase"},{status:503});
 }
}
