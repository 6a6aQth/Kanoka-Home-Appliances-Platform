export type Category =
  | "Washing Machines"
  | "Televisions"
  | "Microwaves"
  | "Refrigerators"
  | "Cookers";

export type District = "Lilongwe" | "Blantyre" | "Mangochi" | "Mzuzu";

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
  /** Display name from `BRAND`. Writes use `brandId`. */
  brand: string;
  brandId?: string;
  /** Display name from `CATALOGUE_TYPE`. Writes use `typeId`. */
  type?: string;
  typeId?: string;
  /** Catalogue-type slug, e.g. `home_appliance`. */
  typeSlug?: string;
  category: Category;
  price: number;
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
  reviews: Review[];
  featured?: boolean;
  newArrival?: boolean;
  /** Cover photo on Vercel Blob. First of imageUrls. */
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
  /** Bundle photo on Vercel Blob. */
  imageUrl?: string;
}

export interface DeliveryStation {
  id?: string;
  district: District;
  address: string;
  mapsUrl: string;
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
