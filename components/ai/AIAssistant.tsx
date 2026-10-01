"use client";

import { usePathname } from "next/navigation";
import { useState, useRef, useEffect } from "react";
import { Sparkles, X, Send, WashingMachine } from "lucide-react";
import { products } from "@/lib/data";
import { formatMWK } from "@/lib/format";
import { OPEN_ASSISTANT_EVENT } from "@/lib/open-assistant";
import Link from "next/link";

interface Message {
  id: string;
  role: "user" | "assistant";
  text: string;
  productSlugs?: string[];
}

const starterPrompts = [
  "Best washing machine under MWK 1.5m",
  "What suits a bachelor flat?",
  "Compare Defy vs LG front loaders",
  "Is the 65\" Samsung TV in stock?",
];

function simulateReply(input: string): Message {
  const q = input.toLowerCase();

  if (q.includes("bachelor") || q.includes("student") || q.includes("flat")) {
    return {
      id: crypto.randomUUID(),
      role: "assistant",
      text: "For a compact space I'd point you to the Bachelor Bundle — a 6kg Midea front loader, a Hisense microwave and a 32\" Samsung TV, bundled below the sum of the parts. If you'd rather build your own, the Defy 6kg front loader is the most compact washer in stock.",
      productSlugs: ["midea-6kg-front-loader-white", "defy-6kg-front-loader-grey"],
    };
  }
  if (q.includes("under") && (q.includes("1.5") || q.includes("1,5") || q.includes("million"))) {
    return {
      id: crypto.randomUUID(),
      role: "assistant",
      text: "Under MWK 1.5m, the Defy 6kg Grey Front Loader and the Midea 6kg Inverter are your best value — both A+++ rated and currently in stock.",
      productSlugs: ["defy-6kg-front-loader-grey", "midea-6kg-front-loader-white"],
    };
  }
  if (q.includes("compare") && q.includes("defy") && q.includes("lg")) {
    return {
      id: crypto.randomUUID(),
      role: "assistant",
      text: "Defy's SteamCure line focuses on hygiene and creasing — strong for daily loads. LG's Direct Drive front loaders remove the belt for a quieter, longer-lived motor and add AI load-sensing. If quiet operation matters most, go LG; if steam hygiene matters most, go Defy.",
      productSlugs: ["defy-9kg-front-loader-steamcure", "lg-8kg-front-loader-inverter-steam-black"],
    };
  }
  if (q.includes("65") && q.includes("samsung")) {
    const p = products.find((p) => p.slug === "samsung-65-144hz-miniled-ai");
    return {
      id: crypto.randomUUID(),
      role: "assistant",
      text: p
        ? `The Samsung 65" 144Hz MiniLED is currently ${p.stockStatus} — ${p.stockCount} units left across our depots. I'd move quickly on this one.`
        : "Let me check our depots for that model.",
      productSlugs: ["samsung-65-144hz-miniled-ai"],
    };
  }
  if (q.includes("warranty")) {
    return {
      id: crypto.randomUUID(),
      role: "assistant",
      text: "Check every item on an order for technical problems in the first 5 days after collection. You do not need to register for that. Registering a serial on the Warranty page, with your order number, is only for the 3-month technical warranty. Physical damage is not covered.",
    };
  }
  if (q.includes("deliver")) {
    return {
      id: crypto.randomUUID(),
      role: "assistant",
      text: "You collect from four stations: Lilongwe (Grand Business Park), Blantyre (Clock Tower Mall), Mzuzu (Clock Tower Mall), and Mangochi (Bus Station). Collection there has no delivery fee. Delivery to a specific address can be arranged; fees vary by location and are confirmed with Kanoka.",
    };
  }
  return {
    id: crypto.randomUUID(),
    role: "assistant",
    text: "Here's what's trending in the showroom right now — the Defy 9kg SteamCure front loader and the Samsung 43\" Crystal UHD are both popular this month. Tell me your budget or the room you're furnishing and I'll narrow it down.",
    productSlugs: ["defy-9kg-front-loader-steamcure", "samsung-43-4k-crystal-uhd"],
  };
}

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
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, typing]);

  useEffect(() => {
    const open = () => setOpen(true);
    window.addEventListener(OPEN_ASSISTANT_EVENT, open);
    return () => window.removeEventListener(OPEN_ASSISTANT_EVENT, open);
  }, []);

  if (pathname?.startsWith("/dashboard")) return null;

  const send = (text: string) => {
    if (!text.trim()) return;
    const userMsg: Message = { id: crypto.randomUUID(), role: "user", text };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setTyping(true);
    window.setTimeout(() => {
      setMessages((prev) => [...prev, simulateReply(text)]);
      setTyping(false);
    }, 900);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Ask Kanoka"
        className={`fixed bottom-5 right-5 z-40 h-12 w-12 items-center justify-center rounded-full bg-indigo-950 text-ivory shadow-plinth transition hover:bg-indigo-900 ${open ? "hidden" : "flex"}`}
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
                <p className="text-sm font-medium text-ivory">Kanoka AI Assistant</p>
                <p className="text-[0.65rem] text-ivory/50">Simulated for demo purposes</p>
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
                  {m.productSlugs && (
                    <div className="mt-3 space-y-2">
                      {m.productSlugs.map((slug) => {
                        const p = products.find((p) => p.slug === slug);
                        if (!p) return null;
                        return (
                          <Link
                            key={slug}
                            href={`/products/${slug}`}
                            onClick={() => setOpen(false)}
                            className="flex items-center gap-3 rounded-xl border border-indigo-950/10 bg-ivory px-3 py-2 transition hover:border-gold-500"
                          >
                            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-950">
                              <WashingMachine className="h-4 w-4 text-gold-400" />
                            </span>
                            <span className="flex-1">
                              <span className="block text-xs font-medium text-indigo-950 line-clamp-1">{p.name}</span>
                              <span className="block font-mono text-[0.7rem] text-indigo-950/60">{formatMWK(p.price)}</span>
                            </span>
                          </Link>
                        );
                      })}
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
