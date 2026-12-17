/**
 * @file src/__tests__/zipEngine.test.ts
 * @description Tests unitaires déterministes du moteur ZIP natif DeflateRaw
 *   (`src/compute/zipEngine.ts`) : aller-retour UTF-8 & binaire, archive vide,
 *   fichier 0 octet, corruption CRC32, troncature, protection anti-Zip-Slip (`..`),
 *   anti-bombe ZIP et déterminisme SHA-256.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_EXTRACTED_TOTAL_BYTES,
  MAX_ZIP_ARCHIVE_BYTES,
  MAX_ZIP_ENTRIES,
  bytesToUtf8,
  computeCrc32,
  computeSha256Hex,
  nativeZipCodec,
  sanitizeZipEntryPath,
  utf8ToBytes,
} from '../compute/zipEngine.ts';

function forgeRawSingleEntryZip(
  entryPath: string,
  method: number,
  payload: Uint8Array,
  declaredUncompressedSize: number,
  crc32Value: number
): Uint8Array {
  const nameBytes = utf8ToBytes(entryPath);
  const localHeaderLen = 30 + nameBytes.byteLength;
  const cdHeaderLen = 46 + nameBytes.byteLength;
  const totalLen = localHeaderLen + payload.byteLength + cdHeaderLen + 22;
  const out = new Uint8Array(totalLen);
  const view = new DataView(out.buffer);

  view.setUint32(0, 0x04034b50, true);
  view.setUint16(4, 20, true);
  view.setUint16(6, 0x0800, true);
  view.setUint16(8, method, true);
  view.setUint32(14, crc32Value, true);
  view.setUint32(18, payload.byteLength, true);
  view.setUint32(22, declaredUncompressedSize, true);
  view.setUint16(26, nameBytes.byteLength, true);
  out.set(nameBytes, 30);
  out.set(payload, localHeaderLen);

  const cdOffset = localHeaderLen + payload.byteLength;
  view.setUint32(cdOffset, 0x02014b50, true);
  view.setUint16(cdOffset + 4, 20, true);
  view.setUint16(cdOffset + 6, 20, true);
  view.setUint16(cdOffset + 8, 0x0800, true);
  view.setUint16(cdOffset + 10, method, true);
  view.setUint32(cdOffset + 16, crc32Value, true);
  view.setUint32(cdOffset + 20, payload.byteLength, true);
  view.setUint32(cdOffset + 24, declaredUncompressedSize, true);
  view.setUint16(cdOffset + 28, nameBytes.byteLength, true);
  view.setUint32(cdOffset + 42, 0, true);
  out.set(nameBytes, cdOffset + 46);

  const eocdOffset = cdOffset + cdHeaderLen;
  view.setUint32(eocdOffset, 0x06054b50, true);
  view.setUint16(eocdOffset + 8, 1, true);
  view.setUint16(eocdOffset + 10, 1, true);
  view.setUint32(eocdOffset + 12, cdHeaderLen, true);
  view.setUint32(eocdOffset + 16, cdOffset, true);
  return out;
}

test('zipEngine — expose les constantes de sécurité attendues', () => {
  assert.equal(MAX_ZIP_ARCHIVE_BYTES, 128 * 1024 * 1024);
  assert.equal(MAX_EXTRACTED_TOTAL_BYTES, 256 * 1024 * 1024);
  assert.equal(MAX_ZIP_ENTRIES, 10_000);
});

test('zipEngine — aller-retour complet UTF-8 (accents, émojis) + DeflateRaw + binaire arbitraire', async () => {
  const readmeText =
    'Cami le Carmalin — Sauvegarde autonome 📒✨\nÉléments vérifiés : àéèêëîïôöùûüç €\n';
  const jsonlLines = Array.from({ length: 40 }, (_, i) =>
    JSON.stringify({
      id: `0193d4a0-0000-7000-8000-${String(i).padStart(12, '0')}`,
      title: `Élément récurrent #${i} 🎯`,
      notes: 'Texte répétitif pour vérifier la compression DeflateRaw effective.',
    })
  ).join('\n');
  const csvText =
    '\uFEFFid;titre;statut;montant_centimes\n' +
    Array.from({ length: 25 }, (_, i) => `${i};"Facture électricité ⚡ #${i}";Activé;12500`).join(
      '\n'
    );
  const binaryData = new Uint8Array(256);
  for (let i = 0; i < binaryData.length; i++) {
    binaryData[i] = (i * 73 + 19) & 0xff;
  }

  const archive = await nativeZipCodec.createZip([
    { path: 'LISEZ-MOI.txt', data: utf8ToBytes(readmeText), mtimeMs: 1_760_000_000_000 },
    { path: 'data/records.jsonl', data: utf8ToBytes(jsonlLines) },
    { path: 'lecture_humaine/elements.csv', data: utf8ToBytes(csvText) },
    { path: 'medias/sample.bin', data: binaryData },
  ]);

  assert.ok(archive.byteLength > 22);
  assert.equal(new DataView(archive.buffer).getUint32(0, true), 0x04034b50);

  const extracted = await nativeZipCodec.extractZip(archive);
  assert.equal(extracted.length, 4);

  const byPath = new Map(extracted.map((e) => [e.path, e]));
  assert.equal(bytesToUtf8(byPath.get('LISEZ-MOI.txt')!.data), readmeText);
  assert.equal(bytesToUtf8(byPath.get('data/records.jsonl')!.data), jsonlLines);
  assert.equal(bytesToUtf8(byPath.get('lecture_humaine/elements.csv')!.data), csvText);
  assert.deepEqual(byPath.get('medias/sample.bin')!.data, binaryData);

  // Vérification de la compression effective DeflateRaw sur un payload répétitif
  const jsonlEntry = byPath.get('data/records.jsonl')!;
  assert.ok(
    jsonlEntry.compressedSize < jsonlEntry.uncompressedSize,
    `DeflateRaw doit compresser le JSONL (${jsonlEntry.compressedSize} < ${jsonlEntry.uncompressedSize})`
  );
});

test('zipEngine — archive vide ([]) et fichier vide (0 octet)', async () => {
  const emptyArchive = await nativeZipCodec.createZip([]);
  assert.equal(emptyArchive.byteLength, 22);
  const extractedEmpty = await nativeZipCodec.extractZip(emptyArchive);
  assert.deepEqual(extractedEmpty, []);

  const zeroByteArchive = await nativeZipCodec.createZip([
    { path: 'vide.txt', data: new Uint8Array(0) },
    { path: 'court.txt', data: utf8ToBytes('ok') },
  ]);
  const extractedZero = await nativeZipCodec.extractZip(zeroByteArchive);
  assert.equal(extractedZero.length, 2);
  assert.equal(extractedZero[0].path, 'vide.txt');
  assert.equal(extractedZero[0].uncompressedSize, 0);
  assert.equal(extractedZero[0].compressedSize, 0);
  assert.equal(extractedZero[0].data.byteLength, 0);
  assert.equal(bytesToUtf8(extractedZero[1].data), 'ok');
});

test('zipEngine — rejette archive corrompue (1 octet modifié -> erreur CRC32) et archive tronquée', async () => {
  // 1. Archive STORE dont 1 octet de donnée est altéré => échec CRC32 explicite
  const rawContent = utf8ToBytes('Donnée critique intègre');
  const validCrc = computeCrc32(rawContent);
  const storeZip = forgeRawSingleEntryZip(
    'data/note.txt',
    0,
    rawContent,
    rawContent.byteLength,
    validCrc
  );
  const corruptedStoreZip = storeZip.slice();
  const payloadOffset = 30 + utf8ToBytes('data/note.txt').byteLength;
  corruptedStoreZip[payloadOffset] ^= 0xff;

  await assert.rejects(
    () => nativeZipCodec.extractZip(corruptedStoreZip),
    /CRC32/i
  );

  // 2. Archive DeflateRaw dont le CRC32 stocké dans le répertoire central est altéré d'1 octet
  const bigText = utf8ToBytes('Ligne répétable pour DeflateRaw\n'.repeat(30));
  const deflatedZip = await nativeZipCodec.createZip([{ path: 'data/records.jsonl', data: bigText }]);
  const corruptedCrcZip = deflatedZip.slice();
  // L'entrée unique dans le répertoire central commence après le header local + payload compressé ;
  // l'octet du CRC32 dans le central directory se trouve à eocdOffset - cdEntryLen + 16.
  const eocdOffset = corruptedCrcZip.byteLength - 22;
  const cdOffset = new DataView(corruptedCrcZip.buffer).getUint32(eocdOffset + 16, true);
  corruptedCrcZip[cdOffset + 16] ^= 0x01;

  await assert.rejects(
    () => nativeZipCodec.extractZip(corruptedCrcZip),
    /CRC32/i
  );

  // 3. Archive tronquée ou trop courte
  await assert.rejects(
    () => nativeZipCodec.extractZip(deflatedZip.subarray(0, 10)),
    /vide ou tronquée/i
  );
  await assert.rejects(
    () => nativeZipCodec.extractZip(deflatedZip.subarray(0, deflatedZip.byteLength - 5)),
    /EOCD|tronqu/i
  );
});

test('zipEngine — bloque tout chemin malveillant (Zip Slip .., chemins absolus, octets nuls) et anti-bombe ZIP', async () => {
  const maliciousPayloads = ['../evil.txt', 'sous/../../evil.txt', '/etc/passwd', 'C:\\evil.txt', 'a\x00b.txt'];
  for (const badPath of maliciousPayloads) {
    assert.throws(() => sanitizeZipEntryPath(badPath), /invalide|non sécurisé/i);
    await assert.rejects(
      () => nativeZipCodec.createZip([{ path: badPath, data: utf8ToBytes('x') }]),
      /invalide|non sécurisé/i
    );
  }

  // Archive forgée contenant un chemin '../evil.txt' à l'extraction
  const evilPayload = utf8ToBytes('pwned');
  const forgedEvilZip = forgeRawSingleEntryZip(
    '../evil.txt',
    0,
    evilPayload,
    evilPayload.byteLength,
    computeCrc32(evilPayload)
  );
  await assert.rejects(
    () => nativeZipCodec.extractZip(forgedEvilZip),
    /Zip Slip|non sécurisé/i
  );

  // Archive forgée déclarant une taille décompressée supérieure à MAX_EXTRACTED_TOTAL_BYTES (anti-zip-bomb)
  const bombZip = forgeRawSingleEntryZip(
    'bomb.bin',
    0,
    evilPayload,
    MAX_EXTRACTED_TOTAL_BYTES + 1,
    computeCrc32(evilPayload)
  );
  await assert.rejects(
    () => nativeZipCodec.extractZip(bombZip),
    /anti-bombe ZIP|excessive/i
  );
});

test('zipEngine — calcul déterministe de computeSha256Hex (y compris sur subarray Uint8Array)', async () => {
  const emptyHex = await computeSha256Hex(new Uint8Array(0));
  assert.equal(
    emptyHex,
    'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
  );

  const abcHex = await computeSha256Hex(utf8ToBytes('abc'));
  assert.equal(
    abcHex,
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
  );

  // Vérification d'un subarray avec byteOffset > 0 (doit hacher exactement la tranche, pas tout le buffer)
  const padded = utf8ToBytes('XXabcYY');
  const slice = padded.subarray(2, 5);
  assert.equal(await computeSha256Hex(slice), abcHex);
});
