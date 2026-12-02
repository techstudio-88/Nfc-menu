"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client";
import { cx } from "@/components/ui";
import { themeStyle } from "@/lib/theme";

export type NavItem = { href: string; label: string; icon: string; group?: string };

const isActive = (href: string, path: string) => path === href || (href !== "/dashboard" && path.startsWith(href + "/"));

export function Shell({ nav, brand, sub, user, restaurantSlug, theme, children }: { nav: NavItem[]; brand: string; sub: string; user: string; restaurantSlug?: string; theme?: { primary?: string | null; accent?: string | null }; children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const isDemo = user.toLowerCase().startsWith("demo-");
  const guest = restaurantSlug ? `/r/${restaurantSlug}?table=T04` : "/";
  const logout = async () => {
    await api("/api/auth/logout", { method: "POST", body: {} });
    router.push("/login");
    router.refresh();
  };

  const links = (dark: boolean) => {
    let lastGroup = "";
    return <nav className="tm-nav space-y-1" aria-label="Main">
      {nav.map((n) => {
        const active = isActive(n.href, path);
        const heading = n.group && n.group !== lastGroup ? <p key={"group-" + n.group} className="tm-nav-group">{n.group}</p> : null;
        lastGroup = n.group || lastGroup;
        return <div key={n.href}>{heading}
          <Link href={n.href} onClick={() => setOpen(false)} aria-current={active ? "page" : undefined}
            className={cx("tm-nav-link group flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition duration-300",
              dark ? active ? "is-active text-white" : "text-emerald-50/75 hover:bg-white/[.07] hover:text-white"
              : active ? "is-active text-emerald-950" : "text-mute hover:bg-emerald-50 hover:text-emerald-950")}>
            <span className={cx("tm-nav-icon flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border text-base transition",
              dark ? (active ? "border-emerald-300/30 bg-emerald-300/15" : "border-white/10 bg-white/5") : (active ? "border-emerald-300/50 bg-white" : "border-line bg-surface"))} aria-hidden>{n.icon}</span>
            <span className="flex-1">{n.label}</span>
            {active && <span className="tm-nav-dot h-1.5 w-1.5 rounded-full bg-emerald-300" />}
          </Link>
        </div>;
      })}
    </nav>;
  };

  const pill = "rounded-full border border-brand/25 bg-surface px-3 py-1.5 text-[10px] font-medium tracking-wider text-brand-deep transition hover:bg-brand hover:text-[#ffffff]";

  return (
    <div className="tm-shell min-h-dvh lg:grid lg:grid-cols-[260px_1fr]" style={themeStyle(theme?.primary, theme?.accent)}>
      <aside className="tm-aside tm-dark sticky top-0 hidden h-dvh flex-col border-r border-white/10 p-5 lg:flex">
        <Link href="/" className="mb-8 block">
          <p className="font-display text-2xl tracking-wide text-white">Tap<span className="gold-text">Menu</span> <span className="text-sm text-white/70">3D</span></p>
          <p className="mt-1 truncate text-xs text-[#c9a1a7]">{brand}</p>
          <span className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[9px] tracking-[.18em] text-[#f4c8cd]"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#f08a96] shadow-[0_0_9px_#f08a96]" /> RESTAURANT STUDIO</span>
        </Link>
        {links(true)}
        <div className="mt-auto space-y-2 border-t border-white/10 pt-4 text-xs text-[#c9a1a7]">
          <p className="truncate">{user}</p>
          <p className="uppercase tracking-wider text-[#ef9aa4]">{sub}</p>
          <button onClick={logout} className="rounded-lg border border-white/15 px-3 py-2 text-[#f3dde0] transition hover:border-[#f08a96]/50 hover:bg-white/5 hover:text-white">↪ Sign out</button>
        </div>
      </aside>

      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-surface/85 px-4 py-3 backdrop-blur-xl lg:hidden">
        <div>
          <p className="font-display text-xl text-ink">Tap<span className="gold-text">Menu</span> <span className="text-xs text-brand">3D</span></p>
          <p className="text-[10px] text-mute">{brand}</p>
        </div>
        <button onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="Menu" className="rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink">{open ? "✕" : "☰"}</button>
      </header>
      {open && <>
        <button className="tm-drawer-backdrop lg:hidden" aria-label="Close navigation" onClick={() => setOpen(false)} />
        <aside className="tm-mobile-drawer tm-dark lg:hidden" aria-label="Mobile navigation">
          <div className="mb-7 flex items-start justify-between">
            <Link href="/" onClick={() => setOpen(false)}><p className="font-display text-2xl text-white">Tap<span className="gold-text">Menu</span> <span className="text-sm text-emerald-300">3D</span></p><p className="mt-1 text-xs text-emerald-100/60">{brand}</p></Link>
            <button onClick={() => setOpen(false)} aria-label="Close menu" className="rounded-xl border border-white/15 px-3 py-2 text-white">✕</button>
          </div>
          {links(true)}
          <div className="mt-auto border-t border-white/10 pt-4 text-xs text-emerald-100/65"><p className="truncate">{user}</p><p className="mt-1 uppercase tracking-widest text-emerald-300">{sub}</p><button onClick={logout} className="mt-3 rounded-xl border border-white/15 px-3 py-2 text-white transition hover:bg-white/10">↪ Sign out</button></div>
        </aside>
      </>}

      <main className="min-w-0 p-4 sm:p-6 lg:p-8">
        {isDemo && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand/20 bg-brand-soft px-4 py-3">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand text-[#ffffff]">✦</span>
              <div>
                <p className="text-xs font-semibold tracking-[.14em] text-brand-deep">DEMO WORKSPACE</p>
                <p className="mt-0.5 text-[11px] text-mute">Explore every panel with isolated sample data. Sessions expire after 24 hours.</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link href="/dashboard" className={pill}>OWNER</Link>
              <Link href="/dashboard/menu" className={pill}>MENU</Link>
              <Link href="/dashboard/orders" className={pill}>ORDERS</Link>
              <Link href="/dashboard/venues" className={pill}>TABLES</Link>
              <Link href={guest} className={pill}>GUEST MENU ↗</Link>
              <Link href="/kitchen" className={pill}>KITCHEN</Link>
              <Link href="/staff" className={pill}>FLOOR</Link>
            </div>
          </div>
        )}
        {children}
      </main>
      <Link href="/demo" className="tm-demo-fab" title="Launch a fresh demo workspace">
        <span aria-hidden>✦</span><span>Try demo</span>
      </Link>
      <button type="button" className="tm-help-fab" onClick={() => setHelpOpen((v) => !v)} aria-expanded={helpOpen} aria-controls="restaurantos-help-panel">
        <span aria-hidden>✦</span> {helpOpen ? "Close help" : "Help centre"}
      </button>
      {helpOpen && <>
        <button type="button" className="tm-help-backdrop" aria-label="Close help centre" onClick={() => setHelpOpen(false)} />
        <section id="restaurantos-help-panel" className="tm-help-panel p-5" role="dialog" aria-modal="true" aria-labelledby="restaurantos-help-title">
          <div className="flex items-start justify-between gap-3">
            <div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-emerald-700">RestaurantOS support</p><h2 id="restaurantos-help-title" className="mt-1 text-xl font-semibold text-ink">How can we help?</h2><p className="mt-1 text-xs text-mute">Quick access to the tools you use most.</p></div>
            <button type="button" onClick={() => setHelpOpen(false)} aria-label="Close" className="rounded-full border border-line px-3 py-1.5 text-sm text-mute">✕</button>
          </div>
          <div className="mt-4 grid gap-2">
            {[
              {href:"/dashboard/menu",icon:"🍽️",title:"Menu & dishes",desc:"Edit items, prices, photos and availability"},
              {href:"/dashboard/orders",icon:"🧾",title:"Orders",desc:"Review incoming orders and order status"},
              {href:"/kitchen",icon:"👨‍🍳",title:"Kitchen display",desc:"Manage preparation and ready orders"},
              {href:"/dashboard/inventory",icon:"📦",title:"Inventory",desc:"Track stock and ingredients"},
              {href:"/dashboard/reports",icon:"📊",title:"Reports & analytics",desc:"Understand sales and performance"},
              {href:"/dashboard/settings",icon:"⚙️",title:"Settings & support",desc:"Workspace settings and contact support"}
            ].map((item) => <Link key={item.href} href={item.href} onClick={() => setHelpOpen(false)} className="flex items-center gap-3 rounded-2xl border border-emerald-100 bg-emerald-50/60 p-3 transition hover:border-emerald-300 hover:bg-emerald-50">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-xl shadow-sm">{item.icon}</span><span className="min-w-0"><span className="block text-sm font-semibold text-ink">{item.title}</span><span className="mt-0.5 block text-[11px] text-mute">{item.desc}</span></span><span className="ml-auto text-emerald-700">›</span>
            </Link>)}
          </div>
          <p className="mt-4 rounded-xl bg-[#f2faf5] px-3 py-2 text-[11px] leading-relaxed text-[#426354]">For a support request, open <b>Settings → Plan & support</b> and send a message. You can follow its status there.</p>
        </section>
      </>}
    </div>
  );
}
