import { config } from "dotenv";
import { createScriptClient } from "../lib/db/script-client";
import { uploadToStorage } from "../lib/storage";

config({ path: ".env.local", quiet: true });
config({ path: ".env", quiet: true });

function isBlobUrl(url: string | null | undefined): url is string {
  return Boolean(url && url.includes("blob.vercel-storage.com"));
}

function keyFromBlobUrl(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.pathname.replace(/^\/+/, "") || `migrated/${Date.now()}.bin`;
  } catch {
    return `migrated/${Date.now()}.bin`;
  }
}

async function copyUrlToR2(url: string, cache: Map<string, string>): Promise<string | null> {
  const cached = cache.get(url);
  if (cached) return cached;

  const res = await fetch(url);
  if (!res.ok) {
    console.error(`Failed to fetch ${url}: HTTP ${res.status}`);
    return null;
  }

  const contentType = res.headers.get("content-type") || "application/octet-stream";
  const bytes = new Uint8Array(await res.arrayBuffer());
  const key = keyFromBlobUrl(url);

  const uploaded = await uploadToStorage(key, bytes, { contentType });
  cache.set(url, uploaded.url);
  return uploaded.url;
}

async function main() {
  const { client } = await createScriptClient();
  const cache = new Map<string, string>();
  let migrated = 0;
  let failed = 0;

  try {
    // 1. Products (image_url and image_urls)
    const products = await client.unsafe<{ id: string; image_url: string | null; image_urls: string[] | null }[]>(
      "SELECT id, image_url, image_urls FROM product WHERE image_url LIKE '%blob.vercel-storage.com%' OR image_urls::text LIKE '%blob.vercel-storage.com%'"
    );
    for (const p of products) {
      let nextPrimary = p.image_url;
      if (isBlobUrl(p.image_url)) {
        const moved = await copyUrlToR2(p.image_url, cache);
        if (moved) {
          nextPrimary = moved;
          migrated++;
        } else {
          failed++;
        }
      }

      let nextUrls = p.image_urls;
      let urlsChanged = false;
      if (Array.isArray(p.image_urls)) {
        nextUrls = await Promise.all(
          p.image_urls.map(async (u) => {
            if (!isBlobUrl(u)) return u;
            const moved = await copyUrlToR2(u, cache);
            if (moved) {
              urlsChanged = true;
              migrated++;
              return moved;
            }
            failed++;
            return u;
          })
        );
      }

      if (nextPrimary !== p.image_url || urlsChanged) {
        await client.unsafe("UPDATE product SET image_url = $1, image_urls = $2::text[] WHERE id = $3", [
          nextPrimary,
          nextUrls,
          p.id,
        ]);
      }
    }

    // 2. Brands (logo_url)
    const brands = await client.unsafe<{ id: string; logo_url: string | null }[]>(
      "SELECT id, logo_url FROM brand WHERE logo_url LIKE '%blob.vercel-storage.com%'"
    );
    for (const b of brands) {
      if (!isBlobUrl(b.logo_url)) continue;
      const moved = await copyUrlToR2(b.logo_url, cache);
      if (moved) {
        await client.unsafe("UPDATE brand SET logo_url = $1 WHERE id = $2", [moved, b.id]);
        migrated++;
      } else {
        failed++;
      }
    }

    // 3. Bundles (image_url)
    const bundles = await client.unsafe<{ id: string; image_url: string | null }[]>(
      "SELECT id, image_url FROM bundle WHERE image_url LIKE '%blob.vercel-storage.com%'"
    );
    for (const bun of bundles) {
      if (!isBlobUrl(bun.image_url)) continue;
      const moved = await copyUrlToR2(bun.image_url, cache);
      if (moved) {
        await client.unsafe("UPDATE bundle SET image_url = $1 WHERE id = $2", [moved, bun.id]);
        migrated++;
      } else {
        failed++;
      }
    }

    // 4. Orders (collection_image_url) & Balance Proofs (image_url)
    const orders = await client.unsafe<{ id: string; collection_image_url: string | null }[]>(
      "SELECT id, collection_image_url FROM orders WHERE collection_image_url LIKE '%blob.vercel-storage.com%'"
    );
    for (const o of orders) {
      if (!isBlobUrl(o.collection_image_url)) continue;
      const moved = await copyUrlToR2(o.collection_image_url, cache);
      if (moved) {
        await client.unsafe("UPDATE orders SET collection_image_url = $1 WHERE id = $2", [moved, o.id]);
        migrated++;
      } else {
        failed++;
      }
    }

    const proofs = await client.unsafe<{ id: string; image_url: string }[]>(
      "SELECT id, image_url FROM balance_proof WHERE image_url LIKE '%blob.vercel-storage.com%'"
    );
    for (const pr of proofs) {
      if (!isBlobUrl(pr.image_url)) continue;
      const moved = await copyUrlToR2(pr.image_url, cache);
      if (moved) {
        await client.unsafe("UPDATE balance_proof SET image_url = $1 WHERE id = $2", [moved, pr.id]);
        migrated++;
      } else {
        failed++;
      }
    }

    console.log(`Migration finished. Migrated: ${migrated}, Failed: ${failed}`);
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
