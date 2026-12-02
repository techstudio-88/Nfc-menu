"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import Hero3D from "@/components/landing/Hero3D";

const features = [
  { icon: "🍽️", title: "A menu guests love", text: "A beautiful, mobile-first digital menu with dish photos, customisations, search and instant ordering." },
  { icon: "⚡", title: "Live orders, no refresh", text: "New orders arrive in real time with clear order tickets, sound alerts and status updates." },
  { icon: "👨‍🍳", title: "Kitchen that stays in sync", text: "Kitchen teams move orders from received to preparing to ready. Guests follow progress live." },
  { icon: "🪑", title: "A smarter dining floor", text: "Manage tables, QR and NFC access, availability and guest service requests from one place." },
  { icon: "📊", title: "Know your numbers", text: "Track sales, popular dishes, order volume, team activity and restaurant performance." },
  { icon: "🏪", title: "One connected workspace", text: "Owner, manager, cashier, waiter and kitchen views designed around the work each team does." },
];

const steps = [
  ["01", "Set up your restaurant", "Your workspace, menu and team are ready in one connected system."],
  ["02", "Place QR or NFC at tables", "Guests scan, browse dishes and order from their own phones."],
  ["03", "Prepare, serve and grow", "Orders flow to the kitchen, guests track progress and managers see the live picture."],
];

export default function MarketingLanding() {
  return (
    <main className="min-h-dvh overflow-hidden bg-[#080b0a] text-white selection:bg-emerald-300 selection:text-emerald-950">
      <div className="pointer-events-none fixed inset-0 -z-0 bg-[radial-gradient(ellipse_at_15%_0%,rgba(16,185,129,.16),transparent_38%),radial-gradient(ellipse_at_90%_30%,rgba(245,158,11,.11),transparent_35%)]" />
      <header className="relative z-20 mx-auto flex max-w-7xl items-center justify-between px-5 py-5 sm:px-8">
        <Link href="/" className="group flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br from-emerald-300 to-emerald-700 text-xl font-black text-[#06251a] shadow-lg shadow-emerald-950/60">T</span>
          <span><span className="block text-lg font-black tracking-tight">TapMenu <span className="text-emerald-300">3D</span></span><span className="block text-[9px] font-semibold uppercase tracking-[.24em] text-white/40">Restaurant operating system</span></span>
        </Link>
        <nav className="hidden items-center gap-8 text-sm text-white/65 md:flex">
          <a href="#features" className="transition hover:text-white">Features</a><a href="#how-it-works" className="transition hover:text-white">How it works</a><a href="#operations" className="transition hover:text-white">Operations</a>
        </nav>
        <div className="flex items-center gap-2">
          <Link href="/login" className="hidden rounded-full px-4 py-2.5 text-sm font-semibold text-white/75 transition hover:bg-white/10 hover:text-white sm:inline-flex">Log in</Link>
          <Link href="/login" className="rounded-full bg-emerald-300 px-4 py-2.5 text-xs font-extrabold text-emerald-950 shadow-lg shadow-emerald-950/40 transition hover:-translate-y-0.5 hover:bg-emerald-200 sm:px-5 sm:text-sm">Get started <span aria-hidden>↗</span></Link>
        </div>
      </header>

      <section className="relative z-10 mx-auto grid min-h-[690px] max-w-7xl items-center gap-10 px-5 pb-20 pt-12 sm:px-8 lg:grid-cols-[1.02fr_.98fr] lg:pb-28 lg:pt-16">
        <div className="relative z-10">
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .65 }} className="inline-flex items-center gap-2 rounded-full border border-emerald-300/20 bg-emerald-300/[.07] px-4 py-2 text-[10px] font-bold uppercase tracking-[.2em] text-emerald-200 sm:text-xs"><span className="h-2 w-2 animate-pulse rounded-full bg-emerald-300"/> The restaurant, in sync</motion.div>
          <motion.h1 initial={{ opacity: 0, y: 28 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .8, delay: .08 }} className="mt-7 max-w-3xl text-[clamp(3.4rem,8vw,6.8rem)] font-black leading-[.91] tracking-[-.075em]">Every table.<br/><span className="bg-gradient-to-r from-emerald-200 via-emerald-400 to-amber-200 bg-clip-text text-transparent">Every order.</span><br/>One system.</motion.h1>
          <motion.p initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .7, delay: .2 }} className="mt-7 max-w-xl text-base leading-7 text-white/55 sm:text-lg sm:leading-8">Meet TapMenu 3D — a connected restaurant platform for digital menus, QR and NFC ordering, live kitchen tickets, table management and real-time business insights.</motion.p>
          <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .7, delay: .3 }} className="mt-9 flex flex-wrap gap-3">
            <Link href="/login" className="group inline-flex items-center gap-3 rounded-full bg-emerald-300 px-7 py-4 text-sm font-extrabold text-emerald-950 shadow-[0_12px_45px_rgba(16,185,129,.2)] transition hover:-translate-y-1 hover:bg-emerald-200">Get started <span className="transition group-hover:translate-x-1">→</span></Link>
            <Link href="/demo" className="inline-flex items-center gap-3 rounded-full border border-white/15 bg-white/[.045] px-7 py-4 text-sm font-bold text-white transition hover:-translate-y-1 hover:border-emerald-200/40 hover:bg-white/10"><span className="grid h-6 w-6 place-items-center rounded-full bg-white/10 text-[10px]">▶</span> Explore live demo</Link>
          </motion.div>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: .55 }} className="mt-10 flex flex-wrap gap-x-6 gap-y-3 text-[11px] font-medium text-white/40"><span>✓ QR + NFC ordering</span><span>✓ Live kitchen workflow</span><span>✓ Mobile-first experience</span></motion.div>
        </div>
        <motion.div initial={{ opacity: 0, scale: .88, rotate: 4 }} animate={{ opacity: 1, scale: 1, rotate: 0 }} transition={{ duration: 1, delay: .15, type: "spring", stiffness: 90 }} className="relative mx-auto aspect-square w-full max-w-[560px]">
          <div className="absolute inset-[8%] rounded-full border border-emerald-200/10 bg-emerald-300/[.025] shadow-[0_0_120px_rgba(16,185,129,.12)]"/>
          <div className="absolute inset-[17%] animate-[spin_42s_linear_infinite] rounded-full border border-dashed border-emerald-100/20"/>
          <div className="absolute inset-[25%] rounded-full bg-gradient-to-br from-emerald-300/10 to-amber-200/5 blur-3xl"/>
          <div className="absolute inset-[12%] grid place-items-center"><Hero3D/></div>
          <motion.div animate={{ y: [0,-9,0] }} transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }} className="absolute left-0 top-[17%] rounded-2xl border border-white/10 bg-[#111916]/90 p-4 shadow-2xl backdrop-blur-xl"><p className="text-[9px] font-bold uppercase tracking-widest text-emerald-200/60">Live orders</p><p className="mt-1 text-2xl font-black">#024 <span className="text-xs font-semibold text-emerald-300">NEW</span></p><p className="mt-1 text-[10px] text-white/40">Table 08 · Just now</p></motion.div>
          <motion.div animate={{ y: [0,10,0] }} transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut", delay: .4 }} className="absolute bottom-[14%] right-0 rounded-2xl border border-white/10 bg-[#111916]/90 p-4 shadow-2xl backdrop-blur-xl"><p className="text-[9px] font-bold uppercase tracking-widest text-white/40">Kitchen status</p><div className="mt-2 flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-amber-300"/><span className="text-sm font-bold">Preparing</span></div><div className="mt-3 h-1.5 w-32 overflow-hidden rounded-full bg-white/10"><div className="h-full w-2/3 rounded-full bg-gradient-to-r from-emerald-300 to-amber-200"/></div></motion.div>
          <div className="absolute right-[7%] top-[10%] rounded-xl border border-white/10 bg-white/[.06] px-3 py-2 text-[10px] font-bold text-white/60 backdrop-blur-xl">NFC · QR READY</div>
        </motion.div>
      </section>

      <section id="features" className="relative z-10 border-y border-white/[.07] bg-white/[.018] px-5 py-24 sm:px-8">
        <div className="mx-auto max-w-7xl">
          <div data-reveal className="max-w-2xl"><p className="text-[10px] font-bold uppercase tracking-[.24em] text-emerald-300">Built for the whole restaurant</p><h2 className="mt-4 text-4xl font-black tracking-tight sm:text-5xl">From the first scan<br/>to the final bill.</h2><p className="mt-5 text-sm leading-7 text-white/50">Give guests a smoother experience and give your team the tools to run service with confidence.</p></div>
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{features.map((f,i)=><motion.article data-reveal key={f.title} whileHover={{ y:-6 }} transition={{ type:"spring", stiffness:260, damping:20 }} className="group rounded-[1.7rem] border border-white/[.08] bg-[#101614]/80 p-6 transition-colors hover:border-emerald-200/25 hover:bg-[#132019]"><span className="grid h-12 w-12 place-items-center rounded-2xl bg-emerald-300/10 text-2xl transition duration-300 group-hover:rotate-[-8deg] group-hover:scale-110">{f.icon}</span><h3 className="mt-6 text-xl font-bold">{f.title}</h3><p className="mt-3 text-sm leading-6 text-white/45">{f.text}</p><span className="mt-6 block text-xs font-bold text-emerald-200/70">Explore capability ↗</span></motion.article>)}</div>
        </div>
      </section>

      <section id="operations" className="relative z-10 mx-auto grid max-w-7xl gap-12 px-5 py-24 sm:px-8 lg:grid-cols-2 lg:items-center">
        <div data-reveal><p className="text-[10px] font-bold uppercase tracking-[.24em] text-amber-200">A better service rhythm</p><h2 className="mt-4 text-4xl font-black tracking-tight sm:text-5xl">Orders move.<br/><span className="text-emerald-300">Everyone knows.</span></h2><p className="mt-5 max-w-xl text-sm leading-7 text-white/50">A guest places an order. A ticket appears for the team. The kitchen updates preparation. The customer follows every stage from their phone while managers see the operation live.</p></div>
        <div data-reveal className="space-y-3">{[["01","Order received","A fresh ticket arrives instantly","text-sky-300"],["02","Preparing","Kitchen team starts the order","text-amber-300"],["03","Ready to serve","Staff sees the ready status","text-emerald-300"]].map(([n,t,d,color])=><div key={n} className="flex items-center gap-4 rounded-2xl border border-white/10 bg-white/[.035] p-4"><span className="grid h-11 w-11 place-items-center rounded-xl bg-white/[.07] text-sm font-black text-white/50">{n}</span><div className="flex-1"><p className={`font-bold ${color}`}>{t}</p><p className="mt-1 text-xs text-white/40">{d}</p></div><span className={`h-2.5 w-2.5 rounded-full ${color.replace("text-","bg-")} shadow-[0_0_18px_currentColor]`}/></div>)}</div>
      </section>

      <section id="how-it-works" className="relative z-10 border-y border-white/[.07] bg-[#0d1210] px-5 py-24 sm:px-8"><div className="mx-auto max-w-7xl"><div data-reveal className="text-center"><p className="text-[10px] font-bold uppercase tracking-[.24em] text-emerald-300">Simple to get started</p><h2 className="mt-4 text-4xl font-black tracking-tight sm:text-5xl">Three steps to a smoother service.</h2></div><div className="mt-14 grid gap-8 md:grid-cols-3">{steps.map(([n,t,d])=><div data-reveal key={n} className="border-t border-emerald-200/20 pt-5"><p className="text-sm font-black text-emerald-300">{n}</p><h3 className="mt-5 text-2xl font-bold">{t}</h3><p className="mt-3 text-sm leading-6 text-white/45">{d}</p></div>)}</div></div></section>

      <section className="relative z-10 px-5 py-24 text-center sm:px-8"><div data-reveal className="mx-auto max-w-4xl rounded-[2rem] border border-emerald-200/15 bg-[radial-gradient(ellipse_at_50%_0%,rgba(16,185,129,.18),transparent_65%),#101714] px-6 py-14 shadow-[0_30px_100px_rgba(0,0,0,.25)] sm:px-14"><p className="text-[10px] font-bold uppercase tracking-[.24em] text-emerald-200">Ready when you are</p><h2 className="mt-4 text-4xl font-black tracking-tight sm:text-6xl">Make every service<br/>feel effortless.</h2><p className="mx-auto mt-5 max-w-xl text-sm leading-7 text-white/50">Explore the demo or sign in to your restaurant workspace and get your team moving.</p><div className="mt-8 flex flex-wrap justify-center gap-3"><Link href="/demo" className="rounded-full border border-white/15 px-7 py-4 text-sm font-bold transition hover:bg-white/10">Explore demo</Link><Link href="/login" className="rounded-full bg-emerald-300 px-7 py-4 text-sm font-extrabold text-emerald-950 transition hover:-translate-y-1 hover:bg-emerald-200">Get started →</Link></div></div></section>
      <footer className="relative z-10 flex flex-wrap items-center justify-between gap-4 border-t border-white/[.07] px-5 py-7 text-xs text-white/35 sm:px-8"><span>© {new Date().getFullYear()} TapMenu 3D. Restaurant operations, connected.</span><div className="flex gap-5"><Link href="/login" className="hover:text-white">Login</Link><Link href="/demo" className="hover:text-white">Demo</Link></div></footer>
    </main>
  );
}
