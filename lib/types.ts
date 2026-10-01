export type Category =
  | "Washing Machines"
  | "Televisions"
  | "Microwaves"
  | "Refrigerators"
  | "Cookers";

export type District = "Lilongwe" | "Blantyre" | "Mangochi" | "Mzuzu" | "Zomba";

export type StockStatus = "In Stock" | "Low Stock" | "Pre-Order" | "Out of Stock";

export interface Review {
  id: string;
  author: string;
  district: District;
  rating: 1 | 2 | 3 | 4 | 5;
  date: string;
  title: string;
  body: string;
  verifiedPurchase: boolean;
}

export interface Product {
  id: string;
  slug: string;
  sku?: string;
  name: string;
  brand: string;
  category: Category;
  /** Seed/legacy only — not shown on the storefront (human declined 3.6 / F1). */
  subCategory?: string;
  price: number;
  compareAtPrice?: number;
  currency: "MWK";
  stockStatus: StockStatus;
  stockCount: number;
  /** Admin-set; when true and count is 0, derived status is Pre-Order (F18). */
  isPreorder?: boolean;
  rating: number;
  reviewCount: number;
  icon: "washer" | "tv" | "microwave" | "fridge" | "cooker";
  specs: { label: string; value: string }[];
  description: string;
  highlights: string[];
  warrantyDays: number;
  reviews: Review[];
  featured?: boolean;
  newArrival?: boolean;
  /** Admin-uploaded Vercel Blob URL, or unset to use the static name map. First of imageUrls. */
  imageUrl?: string;
  /** Up to five Blob URLs. The first is the cover. */
  imageUrls?: string[];
  categoryId?: string;
}

export interface Bundle {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  audience: string;
  productIds: string[];
  bundlePrice: number;
  icon: "bachelor" | "student" | "family" | "newlywed";
}

export interface DeliveryStation {
  id?: string;
  district: District;
  address: string;
  leadTime: string;
  phone: string;
}

export interface Order {
  id: string;
  customer: string;
  district: District;
  items: number;
  total: number;
  status: "Processing" | "Dispatched" | "Delivered" | "Awaiting Payment" | "Payment Failed";
  date: string;
}
