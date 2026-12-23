import { createReadStream } from 'node:fs';
import { mkdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';

/**
 * File storage with two drivers, chosen by environment:
 *
 * - **Vercel Blob (private store)** when the project has a Blob store connected
 *   (`BLOB_READ_WRITE_TOKEN`, or `BLOB_STORE_ID` with Vercel OIDC). Required on Vercel, whose
 *   functions have no persistent disk.
 * - **Local disk** under `STORAGE_DIR` otherwise (local development).
 *
 * Either way files are addressed by a relative "key" (e.g. `employees/12/documents/x.pdf`) stored in
 * the database, and served through `/api/files/<key>` to the employee who owns them and to HR.
 */
export const usesBlob = () => !!(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);

// Local disk is a development fallback (Vercel uses Blob): keep it out of bundle file tracing.
export const storageRoot = () =>
   path.resolve(/*turbopackIgnore: true*/ process.env.STORAGE_DIR ?? './.data/storage');

export { fileUrl } from '@/lib/files';

const safeName = (name: string) => name.replace(/[^a-zA-Z0-9._-]+/g, '_').slice(-80) || 'file';

/** Unique key inside `dir` for a file called `name`. */
export const newKey = (dir: string, name: string) =>
   `${dir}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${safeName(name)}`;

/** Reject keys that could escape the storage namespace. */
export function isSafeKey(key: string) {
   return (
      !!key &&
      !key.startsWith('/') &&
      !key.split('/').some((part) => part === '..' || part === '.' || part === '')
   );
}

const MIME: Record<string, string> = {
   '.png': 'image/png',
   '.jpg': 'image/jpeg',
   '.jpeg': 'image/jpeg',
   '.webp': 'image/webp',
   '.pdf': 'application/pdf',
   '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
   '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
   '.doc': 'application/msword',
};
export const mimeFor = (key: string, fallback = 'application/octet-stream') =>
   MIME[path.extname(key).toLowerCase()] ?? fallback;

function diskPath(key: string) {
   const root = storageRoot();
   const abs = path.resolve(/*turbopackIgnore: true*/ root, key);
   if (abs !== root && !abs.startsWith(root + path.sep)) throw new Error('Invalid storage key');
   return abs;
}

/** Store bytes under `dir`; returns the new key. */
export async function saveBuffer(dir: string, name: string, data: Uint8Array | Buffer, contentType?: string) {
   const key = newKey(dir, name);
   const type = contentType || mimeFor(name);
   if (usesBlob()) {
      const { put } = await import('@vercel/blob');
      await put(key, Buffer.from(data), { access: 'private', contentType: type, addRandomSuffix: false });
   } else {
      const abs = diskPath(key);
      await mkdir(path.dirname(abs), { recursive: true });
      await writeFile(abs, data);
   }
   return key;
}

/** Store an uploaded file; returns the metadata saved in the `files` table. */
export async function saveUpload(dir: string, file: Blob) {
   const originalName = file instanceof File && file.name ? file.name : 'upload';
   const buffer = new Uint8Array(await file.arrayBuffer());
   const mimeType = file.type || mimeFor(originalName);
   const key = await saveBuffer(dir, originalName, buffer, mimeType);
   return {
      path: key,
      originalName,
      mimeType,
      size: buffer.byteLength,
      extension: path.extname(originalName).replace(/^\./, '').toLowerCase(),
   };
}

export interface StoredFile {
   stream: ReadableStream<Uint8Array>;
   size?: number;
   contentType: string;
}

/** Open a stored file for streaming, or null if it doesn't exist. */
export async function readStored(key: string): Promise<StoredFile | null> {
   if (!isSafeKey(key)) return null;
   if (usesBlob()) {
      const { get } = await import('@vercel/blob');
      const result = await get(key, { access: 'private' }).catch(() => null);
      if (!result || result.statusCode !== 200) return null;
      return {
         stream: result.stream,
         size: result.blob.size,
         contentType: result.blob.contentType || mimeFor(key),
      };
   }
   const abs = diskPath(key);
   const info = await stat(abs).catch(() => null);
   if (!info?.isFile()) return null;
   return {
      stream: Readable.toWeb(createReadStream(/*turbopackIgnore: true*/ abs)) as ReadableStream<Uint8Array>,
      size: info.size,
      contentType: mimeFor(key),
   };
}

/** Metadata of a stored file (used to verify direct browser uploads), or null. */
export async function statStored(key: string): Promise<{ size: number; contentType: string } | null> {
   if (!isSafeKey(key)) return null;
   if (usesBlob()) {
      const { head } = await import('@vercel/blob');
      const info = await head(key).catch(() => null);
      return info ? { size: info.size, contentType: info.contentType } : null;
   }
   const info = await stat(diskPath(key)).catch(() => null);
   return info?.isFile() ? { size: info.size, contentType: mimeFor(key) } : null;
}

/** Delete everything under a key prefix (used by the demo reset). */
export async function deletePrefix(prefix: string) {
   if (usesBlob()) {
      const { list, del } = await import('@vercel/blob');
      let cursor: string | undefined;
      do {
         const page = await list({ prefix, cursor, limit: 1000 });
         if (page.blobs.length) await del(page.blobs.map((b) => b.url));
         cursor = page.hasMore ? page.cursor : undefined;
      } while (cursor);
   } else {
      await rm(diskPath(prefix.replace(/\/$/, '')), { recursive: true, force: true });
   }
}
