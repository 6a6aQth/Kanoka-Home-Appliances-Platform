"use client";

import { usePathname } from "next/navigation";
import { useState, useRef, useEffect } from "react";
import { Sparkles, X, Send, WashingMachine, Layers } from "lucide-react";
import { formatMWK } from "@/lib/format";
import { OPEN_ASSISTANT_EVENT } from "@/lib/open-assistant";
import { buildAssistantReply, type AssistantKnowledge } from "@/lib/assistant-engine";
import type { Bundle, DeliveryStation, Product } from "@/lib/types";
import Link from "next/link";

interface Message {
  id: string;
  role: "user" | "assistant";
  text: string;
  products?: Product[];
  bundles?: Bundle[];
}

const starterPrompts = [
  "Washing machine under MWK 1.5m",
  "What bundles do you have?",
  "Where are your collection stations?",
  "How does warranty work?",
];

export default function AIAssistant() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Muli bwanji! I'm the Kanoka shopping assistant. Ask me about products, bundles, stock or delivery to your district.",
    },
  ]);
  const [typing, setTyping] = useState(false);
  const [hideOverFooter, setHideOverFooter] = useState(false);
  const [knowledge, setKnowledge] = useState<AssistantKnowledge>({ products: [], bundles: [], stations: [] });
  const loadedRef = useRef(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, typing]);

  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener(OPEN_ASSISTANT_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_ASSISTANT_EVENT, onOpen);
  }, []);

  useEffect(() => {
    const target = document.getElementById("powered-by-midascreed");
    if (!target || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => setHideOverFooter(Boolean(entry?.isIntersecting)),
      { threshold: 0.05 }
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [pathname]);
  }, []);

  useEffect(() => {
    if (!open || loadedRef.current) return;
    loadedRef.current = true;
    let cancelled = false;
    (async () => {
      try {
        const [pRes, bRes, sRes] = await Promise.all([
          fetch("/api/products"),
          fetch("/api/bundles"),
          fetch("/api/delivery-stations"),
        ]);
        const [pData, bData, sData] = await Promise.all([
          pRes.ok ? (pRes.json() as Promise<Product[]>) : Promise.resolve([]),
          bRes.ok ? (bRes.json() as Promise<Array<Bundle & { bundle_price_mwk?: number }>>) : Promise.resolve([]),
          sRes.ok ? (sRes.json() as Promise<DeliveryStation[]>) : Promise.resolve([]),
        ]);
        if (cancelled) return;
        setKnowledge({
          products: Array.isArray(pData) ? pData : [],
          bundles: Array.isArray(bData)
            ? bData.map((b) => ({ ...b, bundlePrice: b.bundlePrice ?? b.bundle_price_mwk ?? 0 }))
            : [],
          stations: Array.isArray(sData) ? sData : [],
        });
      } catch {
        loadedRef.current = false;
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open]);

  if (pathname?.startsWith("/dashboard")) return null;

  const send = (text: string) => {
    if (!text.trim()) return;
    const userMsg: Message = { id: crypto.randomUUID(), role: "user", text };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setTyping(true);
    window.setTimeout(() => {
      const reply = buildAssistantReply(text, knowledge);
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          text: reply.text,
          products: reply.products,
          bundles: reply.bundles,
        },
      ]);
      setTyping(false);
    }, 350);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Ask Kanoka"
        className={`fixed bottom-5 right-5 z-40 h-12 w-12 items-center justify-center rounded-full bg-indigo-950 text-ivory shadow-plinth transition hover:bg-indigo-900 ${
          open || hideOverFooter ? "hidden" : "flex"
        }`}
      >
        <Sparkles className="h-4 w-4 text-gold-400" />
      </button>

      {open && (
        <div className="fixed bottom-6 right-6 z-50 flex h-[min(640px,80vh)] w-[min(400px,92vw)] flex-col overflow-hidden rounded-3xl border border-gold-500/20 bg-ivory shadow-plinth">
          <div className="flex items-center justify-between bg-indigo-950 px-5 py-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gold-500/20">
                <Sparkles className="h-4 w-4 text-gold-400" />
              </span>
              <div className="leading-tight">
                <p className="text-sm font-medium text-ivory">Kanoka Assistant</p>
                <p className="text-[0.65rem] text-ivory/50">Live catalogue &amp; depot guide</p>
              </div>
            </div>
            <button onClick={() => setOpen(false)} aria-label="Close assistant" className="text-ivory/60 hover:text-ivory">
              <X className="h-4.5 w-4.5" />
            </button>
          </div>

          <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
            {messages.map((m) => (
              <div key={m.id} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    m.role === "user" ? "bg-indigo-950 text-ivory" : "bg-stone-150 text-indigo-950"
                  }`}
                >
                  {m.text}
                  {m.products && m.products.length > 0 && (
                    <div className="mt-3 space-y-2">
                      {m.products.map((p) => (
                        <Link
                          key={p.id}
                          href={`/products/${p.slug}`}
                          onClick={() => setOpen(false)}
                          className="flex items-center gap-3 rounded-xl border border-indigo-950/10 bg-ivory px-3 py-2 transition hover:border-gold-500"
                        >
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-indigo-950">
                            {p.imageUrl ? (
                              <img src={p.imageUrl} alt="" className="h-full w-full object-cover" />
                            ) : (
                              <WashingMachine className="h-4 w-4 text-gold-400" />
                            )}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-xs font-medium text-indigo-950">{p.name}</span>
                            <span className="block font-mono text-[0.7rem] text-indigo-950/60">
                              {formatMWK(p.price)} · {p.stockStatus}
                            </span>
                          </span>
                        </Link>
                      ))}
                    </div>
                  )}
                  {m.bundles && m.bundles.length > 0 && (
                    <div className="mt-3 space-y-2">
                      {m.bundles.map((b) => (
                        <Link
                          key={b.id}
                          href="/bundles"
                          onClick={() => setOpen(false)}
                          className="flex items-center gap-3 rounded-xl border border-gold-500/30 bg-ivory px-3 py-2 transition hover:border-gold-500"
                        >
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-indigo-950">
                            {b.imageUrl ? (
                              <img src={b.imageUrl} alt="" className="h-full w-full object-cover" />
                            ) : (
                              <Layers className="h-4 w-4 text-gold-400" />
                            )}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-xs font-medium text-indigo-950">{b.name}</span>
                            <span className="block font-mono text-[0.7rem] text-indigo-950/60">
                              {formatMWK(b.bundlePrice)} · {b.productIds.length} items
                            </span>
                          </span>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {typing && (
              <div className="flex justify-start">
                <div className="flex items-center gap-1.5 rounded-2xl bg-stone-150 px-4 py-3">
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-indigo-950/40 [animation-delay:0ms]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-indigo-950/40 [animation-delay:150ms]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-indigo-950/40 [animation-delay:300ms]" />
                </div>
              </div>
            )}
          </div>

          <div className="border-t border-indigo-950/10 px-4 py-3">
            <div className="mb-2 flex gap-2 overflow-x-auto no-scrollbar">
              {starterPrompts.map((p) => (
                <button
                  key={p}
                  onClick={() => send(p)}
                  className="shrink-0 rounded-full border border-indigo-950/15 px-3 py-1.5 text-[0.7rem] text-indigo-950/70 hover:border-gold-500 hover:text-indigo-950"
                >
                  {p}
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                send(input);
              }}
              className="flex items-center gap-2"
            >
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about products, stock, bundles…"
                className="flex-1 rounded-full border border-indigo-950/15 bg-ivory px-4 py-2.5 text-sm text-indigo-950 outline-none focus:border-gold-500"
              />
              <button
                type="submit"
                aria-label="Send message"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-950 text-gold-400 transition hover:bg-indigo-900"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
