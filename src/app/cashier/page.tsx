import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { CHANNELS } from "@/lib/channelMeta";
import PosApp from "@/components/PosApp";
import { PageHeader } from "@/components/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Cashier POS · TapMenu" };

export default async function Page() {
  const session = await getSession();
  if (!session?.restaurantId || !session.restaurant || !["owner", "manager", "cashier"].includes(session.role ?? "")) redirect("/login");
  const supabase = await createClient();
  const { data: rows, error } = await supabase.from("tables").select("code")
    .eq("restaurant_id", session.restaurantId).eq("active", true).order("code");
  if (error) throw new Error("Could not load active POS tables.");
  const codes = (rows ?? []).map(row => row.code).filter(code => !CHANNELS[code]);
  return (
    <div>
      <PageHeader title="Counter POS" sub="Take dine-in, takeaway and delivery orders. They reach the kitchen instantly." />
      <PosApp slug={session.restaurant.slug} tableCodes={codes} />
    </div>
  );
}
