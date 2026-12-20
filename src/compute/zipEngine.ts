/**
 * @file src/compute/zipEngine.ts
 * @description Moteur ZIP natif PKZIP v2.0 (`DeflateRaw` via `CompressionStream` / `DecompressionStream`
 *   avec repli `STORE`, contrôle `CRC32` IEEE 802.3, anti-Zip-Slip et plafonds anti-zip-bomb),
 *   100 % compatible navigateur + Node.js (zéro dépendance, zéro DOM).
 */

import type { ZipCodecContract, ZipExtractedEntry, ZipInputEntry } from '../contracts/store.ts';

export const MAX_ZIP_ARCHIVE_BYTES = 128 * 1024 * 1024;
export const MAX_EXTRACTED_TOTAL_BYTES = 256 * 1024 * 1024;
export const MAX_ZIP_ENTRIES = 10_000;

const ZIP_LOCAL_SIG = 0x04034b50;
const ZIP_CENTRAL_SIG = 0x02014b50;
const ZIP_EOCD_SIG = 0x06054b50;
const ZIP_UTF8_FLAG = 0x0800;
const ZIP_STORE = 0;
const ZIP_DEFLATE = 8;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8', { ignoreBOM: true });

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[i] = c >>> 0;
  }
  return table;
})();

/** Encode une chaîne UTF-8 en octets `Uint8Array`. */
export const utf8ToBytes = (text: string): Uint8Array => textEncoder.encode(text);

/** Décode un tampon `Uint8Array` UTF-8 en chaîne de caractères (préserve le BOM éventuel). */
export const bytesToUtf8 = (bytes: Uint8Array): string => textDecoder.decode(bytes);

/** Calcule le condensat hexadécimal SHA-256 (64 car. minuscules) via Web Crypto API. */
export async function computeSha256Hex(bytes: Uint8Array): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle || typeof subtle.digest !== 'function') {
    throw new Error('Web Crypto API (crypto.subtle.digest) indisponible pour SHA-256.');
  }
  const digest = await subtle.digest('SHA-256', toExactArrayBuffer(bytes));
  const out = new Uint8Array(digest);
  let hex = '';
  for (let i = 0; i < out.length; i++) hex += out[i].toString(16).padStart(2, '0');
  return hex;
}

/** Calcule la somme de contrôle CRC32 IEEE 802.3 non signée sur 32 bits. */
export function computeCrc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** Normalise et sécurise un chemin d'entrée ZIP (rejet absolu, `..`, octets nuls/contrôle). */
export function sanitizeZipEntryPath(rawPath: string): string {
  const rawStr = String(rawPath ?? '');
  if (!rawStr || /[\x00-\x1f\x7f]/.test(rawStr)) {
    throw new Error(`Chemin d'entrée ZIP invalide : "${rawPath}".`);
  }
  const trimmed = rawStr.trim();
  if (trimmed.startsWith('/') || trimmed.startsWith('\\') || /^[a-zA-Z]:/.test(trimmed)) {
    throw new Error(`Chemin ZIP absolu non sécurisé refusé (Zip Slip) : "${rawPath}".`);
  }
  const rawSegments = trimmed.replace(/\\/g, '/').split('/');
  if (rawSegments.some((s) => s === '.' || s === '..')) {
    throw new Error(`Chemin ZIP non sécurisé refusé (Zip Slip) : "${rawPath}".`);
  }
  const segments = rawSegments.filter(Boolean);
  if (segments.length === 0 || segments.length > 32) {
    throw new Error(`Chemin d'entrée ZIP invalide : "${rawPath}".`);
  }
  return segments.join('/');
}

function toExactArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  if (bytes.buffer instanceof ArrayBuffer && bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength) {
    return bytes.buffer;
  }
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function msToDosDateTime(ms: number): { dosTime: number; dosDate: number } {
  const d = new Date(Number.isFinite(ms) ? ms : Date.now());
  const year = Math.max(1980, Math.min(2107, d.getFullYear()));
  return {
    dosTime: ((d.getHours() & 0x1f) << 11) | ((d.getMinutes() & 0x3f) << 5) | (Math.floor(d.getSeconds() / 2) & 0x1f),
    dosDate: (((year - 1980) & 0x7f) << 9) | (((d.getMonth() + 1) & 0x0f) << 5) | (d.getDate() & 0x1f),
  };
}

const MAX_ZIP_STREAM_CHUNKS = 1_000_000;

async function readStreamBytesBounded(stream: ReadableStream<Uint8Array>, maxBytes?: number): Promise<Uint8Array> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  let finished = false;
  try {
    for (let chunkIdx = 0; chunkIdx < MAX_ZIP_STREAM_CHUNKS; chunkIdx += 1) {
      const { done, value } = await reader.read();
      if (done) {
        finished = true;
        break;
      }
      if (value && value.byteLength > 0) {
        total += value.byteLength;
        if (maxBytes !== undefined && total > maxBytes) {
          void reader.cancel().catch(() => {});
          throw new Error('Archive ZIP rejetée : taille décompressée excessive (protection anti-bombe ZIP).');
        }
        chunks.push(value);
      }
    }
    if (!finished) {
      void reader.cancel().catch(() => {});
      throw new Error('Archive ZIP rejetée : flux interrompu (nombre maximal de segments dépassé).');
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
      /* Flux déjà libéré */
    }
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

async function deflateRawIfBeneficial(uncompressed: Uint8Array): Promise<Uint8Array | null> {
  if (uncompressed.byteLength < 64 || typeof CompressionStream !== 'function') return null;
  try {
    const cs = new CompressionStream('deflate-raw');
    const writer = cs.writable.getWriter();
    const readPromise = readStreamBytesBounded(cs.readable);
    await writer.write(new Uint8Array(toExactArrayBuffer(uncompressed)));
    await writer.close();
    const compressed = await readPromise;
    return compressed.byteLength < uncompressed.byteLength ? compressed : null;
  } catch {
    return null;
  }
}

async function inflateRawBounded(compressed: Uint8Array, maxBytes: number): Promise<Uint8Array> {
  if (typeof DecompressionStream !== 'function') {
    throw new Error('DecompressionStream("deflate-raw") indisponible pour extraire une entrée compressée.');
  }
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  let aborted = false;
  const readPromise = readStreamBytesBounded(ds.readable, maxBytes);
  void (async () => {
    try {
      for (let off = 0; off < compressed.byteLength && !aborted; off += 4096) {
        const slice = compressed.subarray(off, Math.min(off + 4096, compressed.byteLength));
        await writer.write(new Uint8Array(toExactArrayBuffer(slice)));
      }
      if (!aborted) await writer.close();
    } catch {
      // Annulation déclenchée par dépassement du budget anti-bombe ZIP
    } finally {
      try { writer.releaseLock(); } catch { /* Flux déjà libéré */ }
    }
  })();
  try {
    return await readPromise;
  } catch (err) {
    aborted = true;
    void writer.abort(err).catch(() => {});
    throw err;
  }
}

function writeCommonHeaderFields(
  view: DataView, baseOffset: number, method: number, dosTime: number,
  dosDate: number, crc: number, compLen: number, rawLen: number, nameLen: number
): void {
  view.setUint16(baseOffset, 20, true);
  view.setUint16(baseOffset + 2, ZIP_UTF8_FLAG, true);
  view.setUint16(baseOffset + 4, method, true);
  view.setUint16(baseOffset + 6, dosTime, true);
  view.setUint16(baseOffset + 8, dosDate, true);
  view.setUint32(baseOffset + 10, crc, true);
  view.setUint32(baseOffset + 14, compLen, true);
  view.setUint32(baseOffset + 18, rawLen, true);
  view.setUint16(baseOffset + 22, nameLen, true);
  view.setUint16(baseOffset + 24, 0, true);
}

async function createZipArchive(entries: readonly ZipInputEntry[]): Promise<Uint8Array> {
  if (entries.length > MAX_ZIP_ENTRIES) {
    throw new Error(`Archive ZIP rejetée : trop d'entrées (${entries.length} > ${MAX_ZIP_ENTRIES}).`);
  }
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let currentOffset = 0;

  for (const entry of entries) {
    const nameBytes = utf8ToBytes(sanitizeZipEntryPath(entry.path));
    const rawBytes = entry.data instanceof Uint8Array ? entry.data : new Uint8Array(entry.data);
    const crc = computeCrc32(rawBytes);
    const deflated = await deflateRawIfBeneficial(rawBytes);
    const method = deflated ? ZIP_DEFLATE : ZIP_STORE;
    const payload = deflated ?? rawBytes;
    const { dosTime, dosDate } = msToDosDateTime(entry.mtimeMs ?? Date.now());

    const localHeader = new Uint8Array(30 + nameBytes.byteLength);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, ZIP_LOCAL_SIG, true);
    writeCommonHeaderFields(lv, 4, method, dosTime, dosDate, crc, payload.byteLength, rawBytes.byteLength, nameBytes.byteLength);
    localHeader.set(nameBytes, 30);

    const centralHeader = new Uint8Array(46 + nameBytes.byteLength);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, ZIP_CENTRAL_SIG, true);
    cv.setUint16(4, 20, true);
    writeCommonHeaderFields(cv, 6, method, dosTime, dosDate, crc, payload.byteLength, rawBytes.byteLength, nameBytes.byteLength);
    cv.setUint32(42, currentOffset, true);
    centralHeader.set(nameBytes, 46);

    localParts.push(localHeader, payload);
    centralParts.push(centralHeader);
    currentOffset += localHeader.byteLength + payload.byteLength;
  }

  const centralDirOffset = currentOffset;
  let centralDirSize = 0;
  for (const part of centralParts) centralDirSize += part.byteLength;

  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, ZIP_EOCD_SIG, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralDirSize, true);
  ev.setUint32(16, centralDirOffset, true);

  const totalSize = currentOffset + centralDirSize + eocd.byteLength;
  if (totalSize > MAX_ZIP_ARCHIVE_BYTES) {
    throw new Error('Archive ZIP rejetée : taille finale supérieure au plafond de 128 Mo.');
  }
  const archive = new Uint8Array(totalSize);
  let pos = 0;
  for (const part of localParts) { archive.set(part, pos); pos += part.byteLength; }
  for (const part of centralParts) { archive.set(part, pos); pos += part.byteLength; }
  archive.set(eocd, pos);
  return archive;
}

async function extractZipArchive(zipBytes: Uint8Array): Promise<ZipExtractedEntry[]> {
  if (!(zipBytes instanceof Uint8Array) || zipBytes.byteLength < 22) throw new Error('Archive ZIP vide ou tronquée.');
  if (zipBytes.byteLength > MAX_ZIP_ARCHIVE_BYTES) throw new Error('Archive ZIP rejetée : fichier trop volumineux (max 128 Mo).');
  const view = new DataView(zipBytes.buffer, zipBytes.byteOffset, zipBytes.byteLength);
  let eocdOffset = -1;
  const minSearchOffset = Math.max(0, zipBytes.byteLength - 65557);
  for (let i = zipBytes.byteLength - 22; i >= minSearchOffset; i--) {
    if (view.getUint32(i, true) === ZIP_EOCD_SIG) { eocdOffset = i; break; }
  }
  if (eocdOffset < 0) throw new Error('Signature de fin de répertoire central ZIP (EOCD) introuvable.');

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  if (totalEntries > MAX_ZIP_ENTRIES) {
    throw new Error(`Archive ZIP rejetée : trop d'entrées (${totalEntries} > ${MAX_ZIP_ENTRIES}).`);
  }
  const centralDirSize = view.getUint32(eocdOffset + 12, true);
  const centralDirOffset = view.getUint32(eocdOffset + 16, true);
  if (centralDirOffset + centralDirSize > eocdOffset) throw new Error('Répertoire central ZIP hors limites ou archive tronquée.');

  const extracted: ZipExtractedEntry[] = [];
  const seenPaths = new Map<string, number>();
  let cursor = centralDirOffset;
  let cumulativeUncompressedBytes = 0;

  for (let idx = 0; idx < totalEntries; idx++) {
    if (cursor + 46 > centralDirOffset + centralDirSize) throw new Error('En-tête central ZIP tronqué.');
    if (view.getUint32(cursor, true) !== ZIP_CENTRAL_SIG) {
      throw new Error("Signature d'entrée du répertoire central ZIP invalide.");
    }
    const method = view.getUint16(cursor + 10, true);
    const expectedCrc = view.getUint32(cursor + 16, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const uncompressedSize = view.getUint32(cursor + 24, true);
    const nameLen = view.getUint16(cursor + 28, true);
    const extraLen = view.getUint16(cursor + 30, true);
    const commentLen = view.getUint16(cursor + 32, true);
    const externalAttrs = view.getUint32(cursor + 38, true);
    const localHeaderOffset = view.getUint32(cursor + 42, true);

    if (cursor + 46 + nameLen + extraLen + commentLen > centralDirOffset + centralDirSize) {
      throw new Error('Métadonnées du répertoire central ZIP tronquées.');
    }
    const rawName = bytesToUtf8(zipBytes.subarray(cursor + 46, cursor + 46 + nameLen));
    cursor += 46 + nameLen + extraLen + commentLen;

    const safePath = sanitizeZipEntryPath(rawName);
    if (rawName.endsWith('/') || ((externalAttrs & 0x10) !== 0 && uncompressedSize === 0)) continue;

    const remainingBudget = MAX_EXTRACTED_TOTAL_BYTES - cumulativeUncompressedBytes;
    if (uncompressedSize > remainingBudget) {
      throw new Error('Archive ZIP rejetée : taille totale décompressée excessive (protection anti-bombe ZIP).');
    }
    if (localHeaderOffset + 30 > centralDirOffset) throw new Error(`En-tête local ZIP hors limites pour "${safePath}".`);
    if (view.getUint32(localHeaderOffset, true) !== ZIP_LOCAL_SIG) {
      throw new Error(`Signature d'en-tête local ZIP invalide pour "${safePath}".`);
    }

    const dataStart = localHeaderOffset + 30 + view.getUint16(localHeaderOffset + 26, true) + view.getUint16(localHeaderOffset + 28, true);
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > centralDirOffset) throw new Error(`Données compressées tronquées pour "${safePath}".`);

    const compressedSlice = zipBytes.subarray(dataStart, dataEnd);
    let plainBytes: Uint8Array;
    if (method === ZIP_STORE) {
      if (compressedSlice.byteLength > remainingBudget) {
        throw new Error('Archive ZIP rejetée : taille décompressée excessive (protection anti-bombe ZIP).');
      }
      plainBytes = compressedSlice.slice();
    } else if (method === ZIP_DEFLATE) {
      plainBytes = await inflateRawBounded(compressedSlice, remainingBudget);
    } else {
      throw new Error(`Méthode de compression ZIP non prise en charge (${method}) pour "${safePath}".`);
    }

    if (plainBytes.byteLength !== uncompressedSize) {
      throw new Error(`Taille décompressée incohérente pour "${safePath}" (${plainBytes.byteLength} vs ${uncompressedSize}).`);
    }
    cumulativeUncompressedBytes += plainBytes.byteLength;

    if (computeCrc32(plainBytes) !== expectedCrc) {
      throw new Error(`Contrôle d'intégrité CRC32 échoué pour "${safePath}".`);
    }

    const item: ZipExtractedEntry = { path: safePath, data: plainBytes, compressedSize, uncompressedSize };
    const prevIdx = seenPaths.get(safePath);
    if (prevIdx !== undefined) extracted[prevIdx] = item;
    else { seenPaths.set(safePath, extracted.length); extracted.push(item); }
  }
  return extracted;
}

/** Codec ZIP natif (`DeflateRaw` / `STORE`) implémentant le contrat pur `ZipCodecContract`. */
export const nativeZipCodec: ZipCodecContract = {
  createZip: createZipArchive,
  extractZip: extractZipArchive,
};
