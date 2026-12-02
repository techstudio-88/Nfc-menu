import { Shell } from "@/components/Shell";
import { guard } from "@/lib/guard";

export const dynamic = "force-dynamic";

export default async function Layout({ children }: { children: React.ReactNode }) {
  const s = await guard("owner");
  return (
    <Shell
      brand={s.restaurant!.name}
      sub={s.role!}
      user={s.user.email}
      restaurantSlug={s.restaurant!.slug} theme={{ primary: s.restaurant!.primaryColor, accent: s.restaurant!.accentColor }}
      nav={[
        { href: "/dashboard", label: "Overview", icon: "◈", group: "WORKSPACE" },
        { href: "/dashboard/orders", label: "Live orders", icon: "🔔", group: "OPERATIONS" },
        { href: "/dashboard/pos", label: "Counter POS", icon: "🧾", group: "OPERATIONS" },
        { href: "/dashboard/channels", label: "Order channels", icon: "🛵", group: "OPERATIONS" },
        { href: "/dashboard/menu", label: "Menu", icon: "🍕", group: "RESTAURANT" },
        { href: "/dashboard/venues", label: "Tables & NFC", icon: "📍", group: "RESTAURANT" },
        { href: "/dashboard/team", label: "Team & kitchen", icon: "👥", group: "RESTAURANT" },
        { href: "/dashboard/reports", label: "Reports", icon: "📈", group: "INSIGHTS" },
        { href: "/dashboard/inventory", label: "Inventory", icon: "📦", group: "INSIGHTS" },
        { href: "/dashboard/costing", label: "Costing & recipes", icon: "🧮", group: "INSIGHTS" },
        { href: "/dashboard/settings", label: "Settings", icon: "⚙", group: "MANAGEMENT" },
        { href: "/kitchen", label: "Kitchen display ↗", icon: "🍳", group: "PANELS" },
        { href: "/staff", label: "Floor panel ↗", icon: "🛎", group: "PANELS" },
      ]}
    >
      {children}
    </Shell>
  );
}
