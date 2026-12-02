"use client";

import Link from "next/link";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";

const tabs = ["Guest menu", "Manager", "Kitchen", "Tables"] as const;
type Tab = typeof tabs[number];

export default function DemoPreview() {
  const [tab,setTab] = useState<Tab>("Guest menu");
  return <main className="min-h-dvh bg-[#080b0a] px-4 py-6 text-white sm:px-8 sm:py-10">
    <header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
      <Link href="/" className="text-xl font-black tracking-tight">TapMenu <span className="text-emerald-300">3D</span></Link>
      <div className="flex items-center gap-2"><span className="rounded-full border border-amber-300/20 bg-amber-300/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-200">Sample data · Preview only</span><Link href="/login" className="rounded-full bg-emerald-300 px-4 py-2.5 text-xs font-extrabold text-emerald-950">Get started →</Link></div>
    </header>
    <section className="mx-auto max-w-6xl pt-12">
      <p className="text-[10px] font-bold uppercase tracking-[.24em] text-emerald-300">Explore the experience</p>
      <h1 className="mt-3 text-4xl font-black tracking-tight sm:text-6xl">One restaurant.<br/><span className="text-emerald-300">Every team in sync.</span></h1>
      <p className="mt-4 max-w-2xl text-sm leading-7 text-white/50">Switch between the guest menu, manager dashboard, kitchen ticket board and table map. This preview uses illustrative sample data and does not create real orders.</p>
      <div className="mt-8 flex gap-2 overflow-x-auto rounded-2xl border border-white/10 bg-white/[.03] p-2">{tabs.map(t=><button key={t} onClick={()=>setTab(t)} className={`shrink-0 rounded-xl px-4 py-3 text-xs font-bold transition ${tab===t?"bg-emerald-300 text-emerald-950":"text-white/55 hover:bg-white/10 hover:text-white"}`}>{t}</button>)}</div>
      <div className="mt-5 overflow-hidden rounded-[2rem] border border-white/10 bg-[#101614] p-4 shadow-[0_28px_100px_rgba(0,0,0,.35)] sm:p-7">
        <AnimatePresence mode="wait">
          <motion.div key={tab} initial={{opacity:0,y:12}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-8}} transition={{duration:.22}}>
            {tab==="Guest menu" && <div className="mx-auto max-w-3xl">
              <div className="rounded-[1.5rem] bg-gradient-to-br from-[#274c3d] to-[#15251e] p-6 sm:p-9"><p className="text-[10px] font-bold uppercase tracking-[.2em] text-emerald-200/70">Welcome to</p><h2 className="mt-2 text-4xl font-black">The Green Table</h2><p className="mt-2 text-sm text-white/55">Fresh plates. Good company.</p><div className="mt-5 flex flex-wrap gap-2 text-xs"><span className="rounded-full bg-white/15 px-3 py-2">Table T08</span><span className="rounded-full bg-white/10 px-3 py-2">Scan · Browse · Order</span></div></div>
              <div className="mt-5 flex gap-2 overflow-x-auto text-xs"><span className="rounded-full bg-emerald-300 px-4 py-2 font-bold text-emerald-950">Popular</span><span className="rounded-full bg-white/5 px-4 py-2">Starters</span><span className="rounded-full bg-white/5 px-4 py-2">Mains</span><span className="rounded-full bg-white/5 px-4 py-2">Drinks</span></div>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">{[["🍕","Garden pizza","₹349"],["🥗","Avocado bowl","₹279"],["🍔","House burger","₹299"]].map(([i,n,p])=><article key={n} className="rounded-2xl border border-white/10 bg-white/[.035] p-4"><div className="grid aspect-[5/3] place-items-center rounded-xl bg-gradient-to-br from-emerald-900/50 to-amber-900/20 text-6xl">{i}</div><h3 className="mt-3 font-bold">{n}</h3><div className="mt-2 flex items-center justify-between"><span className="text-sm text-emerald-200">{p}</span><button className="rounded-full bg-emerald-300 px-3 py-1.5 text-xs font-black text-emerald-950">+ Add</button></div></article>)}</div>
            </div>}
            {tab==="Manager" && <div><div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs text-emerald-300">THE GREEN TABLE · OVERVIEW</p><h2 className="mt-1 text-3xl font-black">Good evening, Manager</h2></div><span className="rounded-full bg-emerald-300/10 px-3 py-2 text-xs text-emerald-200">● Sample live view</span></div><div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[["Today’s sales","₹28,450","+12.8%"],["Orders today","86","14 active"],["Average order","₹331","+₹24"],["Tables occupied","18 / 24","75%"]].map(([l,v,s])=><div key={l} className="rounded-2xl border border-white/10 bg-white/[.035] p-5"><p className="text-xs text-white/45">{l}</p><p className="mt-3 text-3xl font-black">{v}</p><p className="mt-2 text-xs text-emerald-300">{s}</p></div>)}</div><div className="mt-4 rounded-2xl border border-white/10 p-5"><p className="font-bold">Service activity</p><div className="mt-5 flex h-36 items-end gap-2">{[35,55,42,70,52,88,64,96,75,82,58,100].map((h,i)=><div key={i} className="flex-1 rounded-t-md bg-gradient-to-t from-emerald-700 to-emerald-300" style={{height:h+"%"}}/>)}</div><div className="mt-2 flex justify-between text-[10px] text-white/35"><span>10 AM</span><span>2 PM</span><span>6 PM</span><span>10 PM</span></div></div></div>}
            {tab==="Kitchen" && <div><p className="text-xs font-bold uppercase tracking-widest text-emerald-300">Kitchen display · Sample tickets</p><h2 className="mt-2 text-3xl font-black">Prep line</h2><div className="mt-5 grid gap-3 lg:grid-cols-3">{[["NEW","Order #104 · T06","2× Garden pizza","1× Lemon soda","text-sky-300"],["PREPARING","Order #103 · T02","1× House burger","1× Fries","text-amber-300"],["READY","Order #102 · T11","2× Avocado bowl","1× Iced tea","text-emerald-300"]].map(([s,n,a,b,col])=><article key={n} className="rounded-2xl border border-white/10 bg-black/20 p-5"><p className={`text-[10px] font-black tracking-widest ${col}`}>{s}</p><h3 className="mt-3 text-lg font-bold">{n}</h3><div className="my-4 border-t border-dashed border-white/15"/><p className="text-sm text-white/70">{a}</p><p className="mt-2 text-sm text-white/70">{b}</p><button className="mt-5 w-full rounded-xl bg-white/10 py-2.5 text-xs font-bold text-white/60">Sample action</button></article>)}</div></div>}
            {tab==="Tables" && <div><p className="text-xs font-bold uppercase tracking-widest text-emerald-300">Floor management · Sample layout</p><h2 className="mt-2 text-3xl font-black">Dining floor</h2><div className="mt-5 flex flex-wrap gap-3 text-xs"><span className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full bg-emerald-400"/>Available</span><span className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full bg-rose-400"/>Occupied</span><span className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full bg-amber-300"/>Booked</span></div><div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">{Array.from({length:18},(_,i)=>{const s=i%7===0?"booked":i%3===0?"occupied":"available";return <div key={i} className={`grid min-h-28 place-items-center rounded-2xl border p-3 ${s==="available"?"border-emerald-300/30 bg-emerald-400/10":s==="occupied"?"border-rose-300/30 bg-rose-400/10":"border-amber-300/30 bg-amber-300/10"}`}><span className="text-xl">▦</span><b className="mt-1 text-lg">T{String(i+1).padStart(2,"0")}</b><span className="text-[9px] font-black uppercase tracking-wider opacity-70">{s}</span></div>})}</div></div>}
          </motion.div>
        </AnimatePresence>
      </div>
      <p className="mt-4 text-center text-[10px] text-white/30">Illustrative preview only · Not connected to a live restaurant database</p>
    </section>
  </main>;
}
