import { randomBytes } from "node:crypto";
import { DeleteObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { del } from "@vercel/blob";

function env(key: string): string {
  return process.env[key]?.trim().replace(/^["']|["']$/g, "") ?? "";
}

function r2Config() {
  const accessKeyId = env("R2_ACCESS_KEY_ID");
  const secretAccessKey = env("R2_SECRET_KEY_ID") || env("R2_SECRET_ACCESS_KEY");
  const endpoint = env("R2_ENDPOINT");
  const bucket = env("R2_BUCKET");
  const publicUrl = env("R2_PUBLIC_URL").replace(/\/+$/, "");

  if (!accessKeyId || !secretAccessKey || !endpoint || !bucket || !publicUrl) {
    return null;
  }
  return { accessKeyId, secretAccessKey, endpoint, bucket, publicUrl };
}

function createR2Client(cfg: NonNullable<ReturnType<typeof r2Config>>) {
  return new S3Client({
    region: "auto",
    endpoint: cfg.endpoint,
    credentials: {
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey,
    },
  });
}

export function isStorageConfigured(): boolean {
  return Boolean(r2Config());
}

/**
 * Uploads a file (or Buffer) to Cloudflare R2 under `key` (optionally with a random suffix)
 * and returns its public HTTPS URL.
 */
export async function uploadToStorage(
  key: string,
  body: File | Buffer | Uint8Array,
  options: { contentType: string; addRandomSuffix?: boolean }
): Promise<{ url: string; key: string }> {
  const cfg = r2Config();
  if (!cfg) {
    throw new Error("Cloudflare R2 storage is not configured");
  }

  let objectKey = key.replace(/^\/+/, "");
  if (options.addRandomSuffix) {
    const suffix = randomBytes(6).toString("hex");
    const dot = objectKey.lastIndexOf(".");
    objectKey = dot > 0 ? `${objectKey.slice(0, dot)}-${suffix}${objectKey.slice(dot)}` : `${objectKey}-${suffix}`;
  }

  const buffer = body instanceof File ? Buffer.from(await body.arrayBuffer()) : Buffer.from(body);
  const client = createR2Client(cfg);

  await client.send(
    new PutObjectCommand({
      Bucket: cfg.bucket,
      Key: objectKey,
      Body: buffer,
      ContentType: options.contentType,
      CacheControl: "public, max-age=31536000, immutable",
    })
  );

  return {
    key: objectKey,
    url: `${cfg.publicUrl}/${objectKey}`,
  };
}

/**
 * Deletes an object by its stored URL (supports both Cloudflare R2 and legacy Vercel Blob URLs).
 */
export async function deleteFromStorage(url: string | null | undefined): Promise<void> {
  if (!url || !url.startsWith("https://")) return;

  const cfg = r2Config();
  if (cfg && url.startsWith(cfg.publicUrl)) {
    const objectKey = url.slice(cfg.publicUrl.length).replace(/^\/+/, "");
    if (!objectKey) return;
    try {
      const client = createR2Client(cfg);
      await client.send(new DeleteObjectCommand({ Bucket: cfg.bucket, Key: objectKey }));
    } catch (err) {
      console.error("r2 delete failed", err instanceof Error ? err.name : "error");
    }
    return;
  }

  const token = env("BLOB_READ_WRITE_TOKEN");
  if (!token || !url.includes("blob.vercel-storage.com")) return;
  try {
    await del(url, { token });
  } catch (err) {
    console.error("blob delete failed", err instanceof Error ? err.name : "error");
  }
}
