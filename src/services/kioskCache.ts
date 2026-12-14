import type { DeviceManifestPayload, ManifestMediaItem } from '../services/manifest';

const DB_NAME = 'bistroscreen_kiosk_db';
const DB_VERSION = 1;
const STORE_KV = 'kv';
const CACHE_NAME = 'bistroscreen-media-v1';

export interface KioskCredentials {
  deviceId: string;
  deviceCode: string;
  deviceName: string;
  deviceToken: string;
}

function openKioskDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_KV)) {
        db.createObjectStore(STORE_KV);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function kvGet<T>(key: string): Promise<T | null> {
  const db = await openKioskDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_KV, 'readonly');
    const req = tx.objectStore(STORE_KV).get(key);
    req.onsuccess = () => resolve((req.result as T) ?? null);
    req.onerror = () => reject(req.error);
  });
}

async function kvSet<T>(key: string, value: T): Promise<void> {
  const db = await openKioskDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_KV, 'readwrite');
    tx.objectStore(STORE_KV).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function kvDel(key: string): Promise<void> {
  const db = await openKioskDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_KV, 'readwrite');
    tx.objectStore(STORE_KV).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getStoredDeviceCode(): Promise<string> {
  let code = await kvGet<string>('deviceCode');
  if (!code) {
    const bytes = new Uint8Array(3);
    crypto.getRandomValues(bytes);
    const hex = Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase();
    code = `KSK-${hex}`;
    await kvSet('deviceCode', code);
  }
  return code;
}

export async function setStoredDeviceCode(code: string): Promise<void> {
  await kvSet('deviceCode', code.toUpperCase());
}

export async function getKioskCredentials(): Promise<KioskCredentials | null> {
  return kvGet<KioskCredentials>('credentials');
}

export async function saveKioskCredentials(creds: KioskCredentials): Promise<void> {
  await kvSet('credentials', creds);
}

export async function clearKioskCredentials(): Promise<void> {
  await kvDel('credentials');
}

export async function getCachedManifest(): Promise<DeviceManifestPayload | null> {
  return kvGet<DeviceManifestPayload>('manifest');
}

export async function clearAllKioskMediaCache(): Promise<void> {
  await kvSet('checksums', {});
  await kvDel('manifest');
  if ('caches' in window) {
    await caches.delete(CACHE_NAME);
  }
}

function sha256FallbackHex(bytes: Uint8Array): string {
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  const w = new Uint32Array(64);
  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }
  return Array.from(H)
    .map((x) => x.toString(16).padStart(8, '0'))
    .join('');
}

export async function sha256HexFromBuffer(buffer: ArrayBuffer): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle?.digest) {
    const digest = await crypto.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return sha256FallbackHex(new Uint8Array(buffer));
}

function mediaCacheKey(mediaId: string): string {
  return `/__kiosk_media/${mediaId}`;
}

export async function getCachedMediaObjectUrl(mediaId: string): Promise<string | null> {
  if (!('caches' in window)) return null;
  const cache = await caches.open(CACHE_NAME);
  const res = await cache.match(mediaCacheKey(mediaId));
  if (!res) return null;
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

async function fetchAndVerifyAsset(
  url: string,
  expectedSha256: string,
  mimeType: string,
  title: string,
  headers?: Record<string, string>
): Promise<{ buffer: ArrayBuffer; mimeType: string }> {
  const response = await fetch(url, headers ? { headers } : undefined);
  if (!response.ok) {
    let detail = `HTTP ${response.status}`;
    try {
      const json = (await response.json()) as { error?: string };
      if (json?.error) detail = `${detail}: ${json.error}`;
    } catch {
      // Non-JSON error response
    }
    throw new Error(detail);
  }
  const buffer = await response.arrayBuffer();
  const computedSha = await sha256HexFromBuffer(buffer);
  if (computedSha !== expectedSha256) {
    throw new Error(`Checksum mismatch for ${title}`);
  }
  return { buffer, mimeType };
}

async function downloadWithRetry(
  item: ManifestMediaItem,
  deviceToken?: string,
  maxRetries = 2
): Promise<{ buffer: ArrayBuffer; mimeType: string }> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await fetchAndVerifyAsset(
        item.downloadUrl,
        item.checksumSha256,
        item.mimeType,
        item.title
      );
    } catch (directErr) {
      lastErr = directErr;
      // Fallback to same-origin authenticated proxy (bypasses missing R2 GET CORS for <=5MB files)
      if (deviceToken && item.proxyUrl) {
        try {
          const separator = item.proxyUrl.includes('?') ? '&' : '?';
          return await fetchAndVerifyAsset(
            `${item.proxyUrl}${separator}proxy=1`,
            item.checksumSha256,
            item.mimeType,
            item.title,
            { Authorization: `Bearer ${deviceToken}` }
          );
        } catch (proxyErr) {
          lastErr = proxyErr;
        }
      }
      if (attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 600 * attempt));
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(`Download failed for ${item.title}`);
}

export interface SyncManifestStats {
  filesTotal: number;
  filesDownloaded: number;
  bytesDownloaded: number;
  failedCount: number;
  errors: Array<{ mediaId: string; title: string; error: string }>;
}

export async function synchronizeManifestAtomically(
  manifest: DeviceManifestPayload,
  onProgress?: (stats: {
    filesTotal: number;
    filesDownloaded: number;
    bytesDownloaded: number;
  }) => void,
  deviceToken?: string
): Promise<SyncManifestStats> {
  const checksumMap = (await kvGet<Record<string, string>>('checksums')) || {};
  const cache = 'caches' in window ? await caches.open(CACHE_NAME) : null;

  // Deduplicate all unique media items referenced across assigned + scheduled playlists
  const uniqueItemsMap = new Map<string, ManifestMediaItem>();
  for (const pl of Object.values(manifest.playlistsById)) {
    for (const item of pl.items) {
      uniqueItemsMap.set(item.mediaId, item);
    }
  }
  const allItems = Array.from(uniqueItemsMap.values());

  // Determine which items are missing or modified
  const needed: ManifestMediaItem[] = [];
  for (const item of allItems) {
    const cachedSha = checksumMap[item.mediaId];
    const hasInCache = cache ? Boolean(await cache.match(mediaCacheKey(item.mediaId))) : false;
    if (!hasInCache || cachedSha !== item.checksumSha256) {
      needed.push(item);
    }
  }

  let filesDownloaded = 0;
  let bytesDownloaded = 0;
  const filesTotal = needed.length;
  const errors: Array<{ mediaId: string; title: string; error: string }> = [];
  if (filesTotal > 0) {
    onProgress?.({ filesTotal, filesDownloaded, bytesDownloaded });
  }

  // Download missing/modified files with bounded concurrency
  const concurrency = Math.max(1, Math.min(4, manifest.security.maxDownloadConcurrency || 2));
  let cursor = 0;

  async function worker() {
    while (cursor < needed.length) {
      const idx = cursor++;
      const item = needed[idx];
      try {
        const { buffer, mimeType } = await downloadWithRetry(item, deviceToken);
        if (cache) {
          const res = new Response(buffer, {
            status: 200,
            headers: { 'Content-Type': mimeType, 'Content-Length': String(buffer.byteLength) },
          });
          await cache.put(mediaCacheKey(item.mediaId), res);
        }
        checksumMap[item.mediaId] = item.checksumSha256;
        filesDownloaded++;
        bytesDownloaded += buffer.byteLength;
        onProgress?.({ filesTotal, filesDownloaded, bytesDownloaded });
      } catch (err) {
        errors.push({
          mediaId: item.mediaId,
          title: item.title,
          error: err instanceof Error ? err.message : 'Download failed',
        });
      }
    }
  }

  if (needed.length > 0) {
    await Promise.all(Array.from({ length: Math.min(concurrency, needed.length) }, () => worker()));
  }

  // Garbage-collect obsolete media assets no longer referenced in any active/scheduled playlist
  if (cache) {
    const activeIds = new Set(allItems.map((i) => i.mediaId));
    for (const oldId of Object.keys(checksumMap)) {
      if (!activeIds.has(oldId)) {
        await cache.delete(mediaCacheKey(oldId));
        delete checksumMap[oldId];
      }
    }
  }

  // Commit checksums and manifest so cached assets + online fallbacks are immediately available
  await kvSet('checksums', checksumMap);
  await kvSet('manifest', manifest);

  return {
    filesTotal,
    filesDownloaded,
    bytesDownloaded,
    failedCount: errors.length,
    errors,
  };
}

export async function estimateStorageUsageMb(): Promise<{ usedMb: number; availableMb: number } | null> {
  try {
    if (navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      const used = Math.round((est.usage || 0) / (1024 * 1024));
      const quota = Math.round((est.quota || 0) / (1024 * 1024));
      return { usedMb: used, availableMb: Math.max(0, quota - used) };
    }
  } catch {
    return null;
  }
  return null;
}
