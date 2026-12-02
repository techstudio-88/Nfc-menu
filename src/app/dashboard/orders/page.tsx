/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";
import { useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { api, useRealtime } from "@/lib/client";
import type { OrderView } from "@/lib/order-types";
import { formatMoney } from "@/lib/pricing";
import { AlertBar, OrderCard } from "@/components/OrderCard";
import { Button, Card, Empty, ErrorState, Loading, PageHeader, useAsync, useToast } from "@/components/ui";

type R = { orders: OrderView[]; employees: { id: string; name: string; title: string }[]; role: string };

export default function OrdersPage() {
  const toast = useToast();
  const [view, setView] = useState<"active" | "history">("active");
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const o = useAsync<R>(() => api<R>(`/api/orders?view=${view}`), [view]);
  const as = useAsync<{ rows: any[] }>(() => api("/api/assist"), []);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const rt = useRealtime({
    scope: "owner",
    onEvents: (e) => {
      const ids = e.filter((x) => x.type === "order_new" && x.orderId).map((x) => x.orderId!);
      if (ids.length) {
        setFresh((s) => new Set([...s, ...ids]));
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setFresh(new Set()), 20000);
      }
      e.forEach((x) => toast(x.title, "info"));
      void o.reload(true);
      void as.reload(true);
    },
  });
  const resolve = async (id: string) => {
    await api("/api/assist", { body: { id } });
    void as.reload(true);
  };

  return (
    <div>
      <PageHeader
        title="Live orders"
        sub="Orders arrive here in real time — no refresh needed."
        actions={
          <div className="flex gap-1">
            <Button variant={view === "active" ? "primary" : "subtle"} onClick={() => setView("active")}>
              Active
            </Button>
            <Button variant={view === "history" ? "primary" : "subtle"} onClick={() => setView("history")}>
              History
            </Button>
          </div>
        }
      />
      <AlertBar rt={rt} />
      <AnimatePresence>
        {view === "active" && o.data?.orders.filter((x) => fresh.has(x.id)).map((x) => (
          <motion.section key={x.id} initial={{ opacity: 0, y: -24, rotateX: -12, scale: .96 }} animate={{ opacity: 1, y: 0, rotateX: 0, scale: 1 }} exit={{ opacity: 0, y: -16, scale: .96 }} transition={{ type: "spring", stiffness: 280, damping: 23 }} className="mb-3 overflow-hidden rounded-2xl border border-emerald-300/35 bg-[linear-gradient(120deg,rgba(16,185,129,.13),rgba(245,158,11,.07))] shadow-[0_16px_42px_-26px_rgba(16,185,129,.5)]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-emerald-200/20 px-4 py-3">
              <div className="flex items-center gap-2"><span className="animate-pulse rounded-full bg-emerald-300 px-2 py-1 text-[9px] font-black uppercase tracking-widest text-emerald-950">New ticket</span><span className="font-display text-xl text-white">Order #{x.orderNo}</span><span className="rounded-lg bg-white/10 px-2 py-1 text-xs text-emerald-100">Table {x.tableCode}</span></div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-200/70">Just arrived</span>
            </div>
            <div className="grid gap-3 px-4 py-3 sm:grid-cols-[1fr_auto] sm:items-center">
              <div className="space-y-1">{x.items.slice(0,3).map((it) => <p key={it.id} className="text-xs text-white/80"><b className="mr-2 text-emerald-200">{it.quantity}×</b>{it.name}{it.variantName ? ` · ${it.variantName}` : ""}</p>)}{x.items.length > 3 && <p className="text-[10px] text-white/40">+ {x.items.length - 3} more items</p>}</div>
              <div className="flex items-center justify-between gap-3 sm:justify-end"><p className="font-display text-xl text-amber-200">{formatMoney(x.total, x.currency)}</p><Button size="sm" variant="primary" onClick={() => document.getElementById(`order-${x.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" })}>Open ticket ↓</Button></div>
            </div>
          </motion.section>
        ))}
      </AnimatePresence>
      {as.data && as.data.rows.length > 0 && (
        <Card className="mb-4 !border-amber-500/40 !bg-amber-500/5">
          <p className="mb-2 text-sm font-medium text-amber-200">🛎 Customer requests</p>
          <ul className="space-y-1.5">
            {as.data.rows.map((r) => (
              <li key={r.id} className="flex items-center justify-between rounded-lg bg-black/30 px-3 py-2 text-sm">
                <span>
                  Table <b>{r.tableCode}</b> — {r.kind === "bill" ? "wants the bill" : r.kind === "water" ? "needs water" : "needs assistance"}
                </span>
                <Button size="sm" onClick={() => resolve(r.id)}>
                  Resolve
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {o.loading && !o.data ? (
        <Loading />
      ) : o.error || !o.data ? (
        <ErrorState message={o.error ?? "Failed"} retry={o.reload} />
      ) : o.data.orders.length === 0 ? (
        <Empty icon="🧾" title={view === "active" ? "No active orders" : "No past orders yet"} text={view === "active" ? "When a guest orders from an NFC card, it lands here with a sound alert." : "Completed and cancelled orders will be listed here."} />
      ) : (
        <div className="grid gap-4 2xl:grid-cols-2">
          {o.data.orders.map((x) => (
            <OrderCard key={x.id} order={x} role={o.data!.role} employees={o.data!.employees} onChange={() => o.reload(true)} highlight={fresh.has(x.id)} />
          ))}
        </div>
      )}
    </div>
  );
}
