import { formatMWK } from "@/lib/format";
import type { Bundle, DeliveryStation, Product } from "@/lib/types";

export interface AssistantKnowledge {
  products: Product[];
  bundles: Bundle[];
  stations: DeliveryStation[];
}

export interface AssistantReply {
  text: string;
  products?: Product[];
  bundles?: Bundle[];
}

const STOP_WORDS = new Set([
  "a", "an", "the", "is", "are", "was", "were", "in", "on", "at", "to", "for", "of", "with",
  "and", "or", "what", "which", "who", "how", "can", "do", "does", "you", "have", "any",
  "me", "my", "i", "we", "under", "below", "less", "than", "max", "budget", "price",
  "around", "about", "best", "good", "cheap", "cheapest", "show", "find", "looking",
  "want", "need", "stock", "available", "mwk", "mk", "kwacha", "compare", "vs", "versus",
]);

function parseBudgetMwk(q: string): number | null {
  const match = q.match(/(?:under|below|less than|max|within|budget|around)\s*(?:mwk|mk)?\s*([\d,.]+)\s*(m|million|k)?/i);
  if (!match) return null;
  const raw = Number(match[1].replace(/,/g, ""));
  if (!Number.isFinite(raw) || raw <= 0) return null;
  const unit = match[2]?.toLowerCase();
  if (unit === "m" || unit === "million") return Math.round(raw * 1_000_000);
  if (unit === "k") return Math.round(raw * 1_000);
  return raw < 1000 ? Math.round(raw * 1_000_000) : Math.round(raw);
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
}

function scoreProduct(product: Product, tokens: string[]): number {
  if (tokens.length === 0) return 0;
  const name = product.name.toLowerCase();
  const brand = product.brand.toLowerCase();
  const category = product.category.toLowerCase();
  const type = (product.type ?? "").toLowerCase();
  const desc = product.description.toLowerCase();
  const highlights = product.highlights.join(" ").toLowerCase();
  const specs = product.specs.map((s) => `${s.label} ${s.value}`).join(" ").toLowerCase();

  let score = 0;
  for (const token of tokens) {
    const singular = token.endsWith("s") && token.length > 3 ? token.slice(0, -1) : token;
    const match = (field: string) => field.includes(token) || (singular !== token && field.includes(singular));
    if (match(name)) score += 5;
    if (match(category)) score += 4;
    if (match(brand)) score += 4;
    if (match(type)) score += 2;
    if (match(highlights) || match(specs)) score += 2;
    if (match(desc)) score += 1;
  }
  return score;
}

function scoreBundle(bundle: Bundle, tokens: string[]): number {
  if (tokens.length === 0) return 0;
  const hay = `${bundle.name} ${bundle.tagline} ${bundle.audience}`.toLowerCase();
  let score = 0;
  for (const token of tokens) {
    if (hay.includes(token)) score += 4;
  }
  return score;
}

function stockSummary(p: Product): string {
  if (p.stockStatus === "In Stock") return `In Stock (${p.stockCount} available)`;
  if (p.stockStatus === "Low Stock") return `Low Stock (${p.stockCount} left)`;
  return p.stockStatus;
}

/**
 * Deterministic, rule-based shopping assistant grounded on live catalogue,
 * bundle, and delivery-station records (no external LLM).
 */
export function buildAssistantReply(input: string, knowledge: AssistantKnowledge): AssistantReply {
  const q = input.trim().toLowerCase();
  const { products, bundles, stations } = knowledge;

  if (q.includes("warranty") || q.includes("guarantee") || q.includes("repair")) {
    return {
      text: "Check every item on an order for technical problems in the first 5 days after collection (no registration needed). Registering a serial on the Warranty page with your order number (e.g. KA00001) covers the 3-month technical warranty once the order is ready for collection. Physical damage is not covered.",
    };
  }

  if (q.includes("deliver") || q.includes("station") || q.includes("depot") || q.includes("collect") || q.includes("pickup") || q.includes("where")) {
    const stationList =
      stations.length > 0
        ? stations.map((s) => `${s.district} (${s.address})`).join(", ")
        : "Lilongwe, Blantyre, Mzuzu, and Mangochi";
    return {
      text: `You can collect free of delivery fee from our stations: ${stationList}. Delivery to a specific address can also be arranged — fees vary by location and are confirmed with Kanoka.`,
    };
  }

  if (q.includes("deposit") || q.includes("pay") || q.includes("balance") || q.includes("airtel") || q.includes("mpamba") || q.includes("bank")) {
    return {
      text: "Checkout takes a 25% deposit via Paychangu Direct Charge (Airtel Money, TNM Mpamba, or bank transfer) on our screen. Once your order reaches Awaiting Balance, you make a bank transfer for the remaining 75% and upload your proof of payment on the order page for staff approval before collection.",
    };
  }

  const budget = parseBudgetMwk(q);
  const tokens = tokenize(q);

  if ((q.includes("compare") || q.includes(" vs ")) && tokens.length >= 2) {
    const picks: Product[] = [];
    for (const token of tokens) {
      const match = products
        .filter((p) => !picks.some((existing) => existing.id === p.id))
        .map((p) => ({ p, s: scoreProduct(p, [token]) }))
        .filter((x) => x.s > 0)
        .sort((a, b) => b.s - a.s)[0];
      if (match) picks.push(match.p);
      if (picks.length >= 3) break;
    }
    if (picks.length >= 2) {
      const summary = picks
        .map((p) => `${p.name} (${formatMWK(p.price)}, ${stockSummary(p)})`)
        .join(" vs ");
      return {
        text: `Here is how those options compare in our live catalogue: ${summary}. Open each product card below to inspect full specs.`,
        products: picks,
      };
    }
  }

  const asksBundle =
    q.includes("bundle") ||
    q.includes("set") ||
    q.includes("package") ||
    q.includes("bachelor") ||
    q.includes("student") ||
    q.includes("newlywed") ||
    q.includes("family");

  if (asksBundle && bundles.length > 0) {
    const rankedBundles = bundles
      .map((b) => ({ b, s: scoreBundle(b, tokens) }))
      .filter((x) => (budget ? x.b.bundlePrice <= budget : true))
      .sort((a, b) => b.s - a.s)
      .slice(0, 3)
      .map((x) => x.b);

    if (rankedBundles.length > 0) {
      const names = rankedBundles.map((b) => `${b.name} (${formatMWK(b.bundlePrice)})`).join(", ");
      return {
        text: `Here are our matching Smart Bundles: ${names}. Each bundle adds all included items as one set.`,
        bundles: rankedBundles,
      };
    }
  }

  const candidateProducts = budget ? products.filter((p) => p.price <= budget) : products;
  const scoredProducts = candidateProducts
    .map((p) => ({ p, s: scoreProduct(p, tokens) }))
    .filter((x) => (tokens.length > 0 ? x.s > 0 : true))
    .sort((a, b) => b.s - a.s || (a.p.stockStatus === "Out of Stock" ? 1 : -1) || a.p.price - b.p.price);

  if (scoredProducts.length > 0) {
    const top = scoredProducts.slice(0, 3).map((x) => x.p);
    const asksStock = q.includes("stock") || q.includes("available") || q.includes("left") || q.includes("pre-order") || q.includes("preorder");
    if (asksStock) {
      const details = top.map((p) => `${p.name}: ${stockSummary(p)} at ${formatMWK(p.price)}`).join("; ");
      return {
        text: `Current stock status — ${details}.`,
        products: top,
      };
    }
    if (budget) {
      return {
        text: `Here are ${top.length === 1 ? "the closest match" : "top matches"} under ${formatMWK(budget)}:`,
        products: top,
      };
    }
    return {
      text: `Here ${top.length === 1 ? "is the best match" : "are the closest matches"} from our live catalogue:`,
      products: top,
    };
  }

  if (budget) {
    return {
      text: `I couldn't find an item under ${formatMWK(budget)} matching that request. Try raising your budget or ask about our Smart Bundles.`,
      bundles: bundles.slice(0, 2),
    };
  }

  const featured = products.filter((p) => p.featured && p.stockStatus !== "Out of Stock").slice(0, 2);
  const fallbackProducts = featured.length > 0 ? featured : products.slice(0, 2);
  return {
    text: "I can help you find appliances by category, brand, or budget (e.g. \"washing machine under 1.5m\"), check live stock, compare models, or explain bundles, delivery stations, and warranty. Here are a few popular picks:",
    products: fallbackProducts,
    bundles: bundles.slice(0, 1),
  };
}
