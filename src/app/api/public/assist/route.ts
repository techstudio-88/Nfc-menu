import { body, handle, HttpError } from "@/lib/api";
import { createClient } from "@/lib/supabase/server";

export const POST=handle(async(req)=>{
 const b=await body<{slug:string;tableCode?:string;cardToken?:string;kind?:string;message?:string}>(req);
 const supabase=await createClient();
 const {data,error}=await supabase.rpc("create_public_assistance",{
  p_slug:String(b.slug??"").toLowerCase(),p_table_code:b.tableCode??undefined,p_card_token:b.cardToken??undefined,
  p_kind:["waiter","bill","water","help","payment"].includes(String(b.kind))?String(b.kind):"waiter",
  p_message:String(b.message??"").slice(0,500),
 });
 if(error)throw new HttpError(422,"Could not send assistance request. Check the table QR/NFC and try again.");
 return (data??{ok:true}) as unknown as Record<string,unknown>;
});
