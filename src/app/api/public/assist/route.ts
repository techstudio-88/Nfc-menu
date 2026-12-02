import { body, handle, HttpError } from "@/lib/api";
import { createPublicClient } from "@/lib/supabase/server";

export const POST=handle(async(req)=>{
 const b=await body<{slug?:string;tableCode?:string;cardToken?:string;kind?:string;message?:string}>(req);
 const slug=String(b.slug??"").trim().toLowerCase();
 if(!slug)throw new HttpError(400,"Restaurant slug is required.");
 const supabase=createPublicClient();
 const {data,error}=await supabase.rpc("create_public_assistance",{
  p_slug:slug,p_table_code:String(b.tableCode??""),p_card_token:String(b.cardToken??""),
  p_kind:["waiter","bill","water","help","payment"].includes(String(b.kind))?String(b.kind):"waiter",
  p_message:String(b.message??"").slice(0,500),
 });
 if(error)throw new HttpError(422,"Could not send assistance request. Check the table QR/NFC and try again.");
 return (data??{ok:true}) as unknown as Record<string,unknown>;
});
