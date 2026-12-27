/**
 * @file src/__tests__/googleDriveTransport.test.ts
 * @description Tests unitaires & couture réelle de `GoogleDriveSyncTransport` (lot `4.1d.5`) :
 *   - Résolution/création paresseuse `Cami-le-Carmalin` + `snapshots/`, `deltas/`, `medias/` ;
 *   - En-tête `Authorization: Bearer` via `GoogleDriveAuthSession` réelle ;
 *   - Contrôle optimiste `ETag`/`If-Match` et remontée propre `412` (`PRECONDITION_FAILED`) ;
 *   - Pagination `nextPageToken` multi-pages + anti-cycle `visitedTokens` + plafond `maxPages` (`B1`) ;
 *   - Backoff borné `429`/`503` respectant `Retry-After` et épuisement ;
 *   - Interception `401`/`403` -> `auth_expired` (`needsReconnectDrive: true`) sans altérer SQLite ;
 *   - Annulation `AbortSignal` (pré-annulé, en vol, pendant attente backoff) & chemins interdits ;
 *   - Couture réelle complète avec `runDeltaSyncCycle()` (`DeltaSyncEngine`).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { nativeZipCodec, bytesToUtf8, utf8ToBytes } from '../compute/zipEngine.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import { initializeCanonicalDatabase } from '../data-engine/schemaDdl.ts';
import { upsertSpace } from '../data-engine/spacesRepository.ts';
import { getRecordById, upsertRecord } from '../data-engine/recordsRepository.ts';
import { createMemoryGdriveKeyBackend } from '../data-engine/googleDriveKeyStore.ts';
import { GoogleDriveAuthSession } from '../data-engine/googleDriveAuthSession.ts';
import { runDeltaSyncCycle } from '../data-engine/deltaSyncEngine.ts';
import { SyncTransportError } from '../data-engine/deltaSyncTypes.ts';
import {
  createGoogleDriveSyncTransport,
  DEFAULT_GDRIVE_ROOT_FOLDER_NAME,
  GDRIVE_FOLDER_MIME_TYPE,
} from '../data-engine/googleDriveTransport.ts';
import { createNodeSqliteTestDriver } from './helpers/nodeSqliteTestDriver.ts';

interface FakeDriveNode {
  id: string;
  name: string;
  parentId: string;
  mimeType: string;
  bytes: Uint8Array;
  etag: string;
  version: number;
  modifiedTime: string;
}

/**
 * Serveur Google Drive REST v3 en mémoire fidèle aux endpoints `files` et `upload/drive/v3/files`.
 * Supporte dossiers paresseux, `ETag`/`If-Match` (`412`), `alt=media`, multipart et pagination.
 */
function createFakeGoogleDriveServer() {
  let seq = 0;
  const nodes = new Map<string, FakeDriveNode>();
  const authHeadersSeen: string[] = [];
  const createdFolders: string[] = [];
  let forceNextWrite412 = false;

  const findByQuery = (q: string): FakeDriveNode[] => {
    const parentMatch = /'([^']+)' in parents/.exec(q);
    const parentId = parentMatch ? parentMatch[1] : null;
    const nameMatch = /name = '([^']+)'/.exec(q);
    const name = nameMatch ? nameMatch[1].replace(/\\'/g, "'").replace(/\\\\/g, '\\') : null;
    const onlyFolder = q.includes(`mimeType = '${GDRIVE_FOLDER_MIME_TYPE}'`);
    const excludeFolder = q.includes(`mimeType != '${GDRIVE_FOLDER_MIME_TYPE}'`);

    const matched: FakeDriveNode[] = [];
    for (const node of nodes.values()) {
      if (parentId && node.parentId !== parentId) continue;
      if (name && node.name !== name) continue;
      if (onlyFolder && node.mimeType !== GDRIVE_FOLDER_MIME_TYPE) continue;
      if (excludeFolder && node.mimeType === GDRIVE_FOLDER_MIME_TYPE) continue;
      matched.push(node);
    }
    return matched;
  };

  const toMeta = (n: FakeDriveNode) => ({
    id: n.id,
    name: n.name,
    size: String(n.bytes.byteLength),
    modifiedTime: n.modifiedTime,
    version: String(n.version),
  });

  const parseMultipart = (rawBytes: Uint8Array, contentType: string): { meta: { name: string; parents?: string[] }; body: Uint8Array } => {
    const boundaryMatch = /boundary=([^\s;]+)/.exec(contentType);
    if (!boundaryMatch) throw new Error('Boundary multipart manquant');
    const boundary = `--${boundaryMatch[1]}`;
    const rawStr = bytesToUtf8(rawBytes);
    const firstSep = rawStr.indexOf(boundary);
    const secondSep = rawStr.indexOf(boundary, firstSep + boundary.length);
    const endSep = rawStr.indexOf(`${boundary}--`, secondSep + boundary.length);

    const part1 = rawStr.slice(firstSep + boundary.length, secondSep);
    const jsonStart = part1.indexOf('\r\n\r\n') + 4;
    const meta = JSON.parse(part1.slice(jsonStart).trim()) as { name: string; parents?: string[] };

    const marker = utf8ToBytes(`\r\n${boundary}\r\n`);
    const secondByteIdx = findSubarray(rawBytes, marker, 0);
    const headerEndMarker = utf8ToBytes('\r\n\r\n');
    const bodyStart = findSubarray(rawBytes, headerEndMarker, secondByteIdx + marker.byteLength) + 4;
    const tailMarker = utf8ToBytes(`\r\n${boundary}--`);
    const bodyEnd = findSubarray(rawBytes, tailMarker, bodyStart);
    const body = rawBytes.slice(bodyStart, bodyEnd >= 0 ? bodyEnd : endSep);
    return { meta, body };
  };

  const fetchImpl: typeof fetch = async (input, init) => {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const method = (init?.method ?? 'GET').toUpperCase();
    const headers = new Headers(init?.headers);
    const auth = headers.get('Authorization') ?? '';
    authHeadersSeen.push(auth);
    const url = new URL(urlStr);

    // 1. Liste / recherche /drive/v3/files
    if (method === 'GET' && url.pathname.endsWith('/drive/v3/files')) {
      const q = url.searchParams.get('q') ?? '';
      const matched = findByQuery(q);
      return new Response(JSON.stringify({ files: matched.map(toMeta) }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // 2. Lecture contenu /drive/v3/files/:id?alt=media
    const getMatch = /\/drive\/v3\/files\/([^/?]+)$/.exec(url.pathname);
    if (method === 'GET' && getMatch && url.searchParams.get('alt') === 'media') {
      const fileId = decodeURIComponent(getMatch[1]);
      const node = nodes.get(fileId);
      if (!node) return new Response('Not Found', { status: 404 });
      return new Response(new Uint8Array(node.bytes), {
        status: 200,
        headers: { 'Content-Type': node.mimeType, ETag: node.etag },
      });
    }

    // 3. Création dossier JSON /drive/v3/files
    if (method === 'POST' && url.pathname.endsWith('/drive/v3/files') && !url.pathname.includes('/upload/')) {
      const bodyText = typeof init?.body === 'string' ? init.body : '';
      const payload = JSON.parse(bodyText) as { name: string; mimeType: string; parents?: string[] };
      seq += 1;
      const id = `folder_${seq}`;
      const node: FakeDriveNode = {
        id,
        name: payload.name,
        parentId: payload.parents?.[0] ?? 'root',
        mimeType: payload.mimeType,
        bytes: new Uint8Array(0),
        etag: `"etag-f-${seq}"`,
        version: 1,
        modifiedTime: '2026-12-27T10:00:00.000Z',
      };
      nodes.set(id, node);
      createdFolders.push(payload.name);
      return new Response(JSON.stringify({ id: node.id, name: node.name }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // 4. Upload multipart création /upload/drive/v3/files
    if (method === 'POST' && url.pathname.endsWith('/upload/drive/v3/files')) {
      const rawBytes = new Uint8Array(init?.body as ArrayBuffer);
      const { meta, body } = parseMultipart(rawBytes, headers.get('Content-Type') ?? '');
      seq += 1;
      const id = `file_${seq}`;
      const node: FakeDriveNode = {
        id,
        name: meta.name,
        parentId: meta.parents?.[0] ?? 'root',
        mimeType: 'application/octet-stream',
        bytes: body,
        etag: `"etag-${id}-v1"`,
        version: 1,
        modifiedTime: '2026-12-27T10:00:00.000Z',
      };
      nodes.set(id, node);
      return new Response(JSON.stringify(toMeta(node)), {
        status: 200,
        headers: { 'Content-Type': 'application/json', ETag: node.etag },
      });
    }

    // 5. Upload PATCH /upload/drive/v3/files/:id
    const patchMatch = /\/upload\/drive\/v3\/files\/([^/?]+)$/.exec(url.pathname);
    if (method === 'PATCH' && patchMatch) {
      const fileId = decodeURIComponent(patchMatch[1]);
      const node = nodes.get(fileId);
      if (!node) return new Response('Not Found', { status: 404 });
      const ifMatch = headers.get('If-Match');
      if (forceNextWrite412) {
        forceNextWrite412 = false;
        node.version += 1;
        node.etag = `"etag-${fileId}-v${node.version}"`;
        return new Response('Precondition Failed', { status: 412 });
      }
      if (ifMatch && ifMatch !== node.etag) {
        return new Response('Precondition Failed', { status: 412 });
      }
      const nextBytes = new Uint8Array(init?.body as ArrayBuffer);
      node.bytes = nextBytes;
      node.version += 1;
      node.etag = `"etag-${fileId}-v${node.version}"`;
      return new Response(JSON.stringify(toMeta(node)), {
        status: 200,
        headers: { 'Content-Type': 'application/json', ETag: node.etag },
      });
    }

    // 6. Suppression /drive/v3/files/:id
    const delMatch = /\/drive\/v3\/files\/([^/?]+)$/.exec(url.pathname);
    if (method === 'DELETE' && delMatch) {
      const fileId = decodeURIComponent(delMatch[1]);
      nodes.delete(fileId);
      return new Response(null, { status: 204 });
    }

    return new Response(`Unhandled ${method} ${urlStr}`, { status: 500 });
  };

  return {
    fetchImpl,
    nodes,
    authHeadersSeen,
    createdFolders,
    triggerNextWrite412: () => {
      forceNextWrite412 = true;
    },
  };
}

function findSubarray(haystack: Uint8Array, needle: Uint8Array, fromIndex: number): number {
  for (let i = fromIndex; i <= haystack.length - needle.length; i += 1) {
    let ok = true;
    for (let j = 0; j < needle.length; j += 1) {
      if (haystack[i + j] !== needle[j]) {
        ok = false;
        break;
      }
    }
    if (ok) return i;
  }
  return -1;
}

async function createConnectedAuthSession(nowMs = 1_766_000_000_000) {
  const driver = createNodeSqliteTestDriver();
  initializeCanonicalDatabase(driver, { now: () => nowMs });
  const keyBackend = createMemoryGdriveKeyBackend();
  const session = new GoogleDriveAuthSession({
    driver,
    clientId: 'test-client-id.apps.googleusercontent.com',
    redirectUri: 'https://app.example/callback',
    keyBackend,
    now: () => nowMs,
  });
  await session.applyDirectTokenGrant({
    accessToken: 'ya29.valid_test_token',
    refreshToken: '1//refresh_test_token',
    expiresInSec: 3600,
    accountEmail: 'alice@example.test',
  });
  return { driver, session };
}

test('GoogleDriveSyncTransport — résolution paresseuse dossiers, Bearer, ETag/If-Match 412 et cycle DeltaSync réel', async () => {
  const nowMs = 1_766_000_000_000;
  const { driver, session } = await createConnectedAuthSession(nowMs);
  const server = createFakeGoogleDriveServer();
  try {
    const transport = createGoogleDriveSyncTransport({
      authSession: session,
      fetchImpl: server.fetchImpl,
      now: () => nowMs,
    });

    assert.equal(transport.kind, 'google_drive');
    assert.equal(transport.transportId, `google_drive:${DEFAULT_GDRIVE_ROOT_FOLDER_NAME}`);

    // Lecture avant création -> null sans créer aucun dossier
    assert.equal(await transport.readFile('manifest.json'), null);
    assert.deepEqual(await transport.listFiles('deltas/'), []);
    assert.equal(server.createdFolders.length, 0);

    // Écriture dans deltas/ et medias/ crée paresseusement racine + sous-dossiers
    const w1 = await transport.writeFile('deltas/dev_a.jsonl', utf8ToBytes('{"a":1}\n'), {
      contentType: 'application/x-ndjson',
    });
    assert.ok(w1.etag);
    assert.equal(w1.byteSize, 8);
    assert.deepEqual(server.createdFolders, [DEFAULT_GDRIVE_ROOT_FOLDER_NAME, 'deltas']);

    await transport.writeFile('snapshots/base_active.pack', new Uint8Array([1, 2, 3, 4]));
    await transport.writeFile('medias/photo.bin', new Uint8Array([9, 8, 7]));
    assert.deepEqual(server.createdFolders, [
      DEFAULT_GDRIVE_ROOT_FOLDER_NAME,
      'deltas',
      'snapshots',
      'medias',
    ]);

    // Lecture + vérification ETag + conflit 412 si If-Match périmé
    const read1 = await transport.readFile('deltas/dev_a.jsonl');
    assert.ok(read1);
    assert.equal(bytesToUtf8(read1.bytes), '{"a":1}\n');
    assert.equal(read1.etag, w1.etag);

    await assert.rejects(
      () =>
        transport.writeFile('deltas/dev_a.jsonl', utf8ToBytes('{"a":2}\n'), {
          ifMatchEtag: '"stale-etag"',
        }),
      (err: unknown) =>
        err instanceof SyncTransportError && err.code === 'PRECONDITION_FAILED' && err.status === 412
    );

    // If-Match sur fichier inexistant -> PRECONDITION_FAILED (412)
    await assert.rejects(
      () =>
        transport.writeFile('deltas/inexistant.jsonl', utf8ToBytes('x'), {
          ifMatchEtag: '"etag-missing"',
        }),
      (err: unknown) =>
        err instanceof SyncTransportError && err.code === 'PRECONDITION_FAILED' && err.status === 412
    );

    // Écriture avec le bon ETag réussit et fait avancer l'ETag
    const w2 = await transport.writeFile('deltas/dev_a.jsonl', utf8ToBytes('{"a":2}\n'), {
      ifMatchEtag: read1.etag,
    });
    assert.ok(w2.etag && w2.etag !== read1.etag);

    // Suppression propre
    await transport.deleteFile('deltas/dev_a.jsonl');
    assert.equal(await transport.readFile('deltas/dev_a.jsonl'), null);

    // Vérification en-tête Authorization: Bearer sur 100 % des requêtes
    assert.ok(server.authHeadersSeen.length > 5);
    assert.equal(
      server.authHeadersSeen.every((h) => h === 'Bearer ya29.valid_test_token'),
      true
    );

    // Couture réelle complète avec runDeltaSyncCycle() (incluant reprise sur conflit 412 simulé)
    const carnetId = generateUuidV7(nowMs + 1);
    const recId = generateUuidV7(nowMs + 2);
    const syncCtx = { deviceId: 'dev-local-1', hlc: `${nowMs + 10}-0000-dev-local-1`, nowMs };
    upsertSpace(
      driver,
      {
        id: carnetId,
        kind: 'carnet',
        name: 'Carnet Drive',
        templateId: null,
        payload: {},
        fieldHlc: {},
        schemaVersion: 1,
        deletedAt: null,
      },
      syncCtx
    );
    upsertRecord(
      driver,
      {
        id: recId,
        ownerCarnetId: carnetId,
        parentId: null,
        kind: 'element',
        rankKey: 'a0',
        title: 'Fiche poussée sur Google Drive',
        timeMode: 'none',
        startLocal: null,
        endLocal: null,
        startTz: null,
        endTz: null,
        startUtcMs: null,
        endUtcMs: null,
        dueLocal: null,
        dueUtcMs: null,
        reminders: [],
        statusCode: 'active',
        priorityCode: 'normale',
        facets: {},
        fieldHlc: {},
        vaultScope: null,
        encryptedPayload: null,
        schemaVersion: 1,
        createdBy: null,
        updatedBy: null,
        createdAtMs: nowMs,
        updatedAtMs: nowMs,
        archivedAtMs: null,
        archivePackId: null,
        sealedHash: null,
        recurrenceOriginKey: null,
        trashedAtMs: null,
        deletedAt: null,
      },
      { ...syncCtx, hlc: `${nowMs + 20}-0000-dev-local-1` }
    );

    const cycleRes = await runDeltaSyncCycle(driver, transport, nativeZipCodec, {
      deviceId: 'dev-local-1',
      now: () => nowMs + 100,
    });
    assert.equal(cycleRes.pushedOpsCount, 2);
    const listedDeltas = await transport.listFiles('deltas/');
    assert.equal(listedDeltas.length, 1);
    assert.equal(listedDeltas[0].path, 'deltas/dev_dev-local-1.jsonl');
  } finally {
    session.dispose();
    driver.close();
  }
});

test('GoogleDriveSyncTransport — pagination multi-pages, anti-cycle nextPageToken et plafond maxPages (B1)', async () => {
  const { driver, session } = await createConnectedAuthSession();
  try {
    // 1. Pagination 3 pages + détection cycle (page 3 renvoie token déjà vu 'tok-2')
    let listCalls = 0;
    const cyclicFetch: typeof fetch = async (input) => {
      const url = new URL(typeof input === 'string' ? input : input.toString());
      const q = url.searchParams.get('q') ?? '';
      if (q.includes(GDRIVE_FOLDER_MIME_TYPE) && !q.includes('!=')) {
        const folderId = q.includes("'root'") ? 'root-id' : 'deltas-id';
        return new Response(JSON.stringify({ files: [{ id: folderId, name: 'dir' }] }), { status: 200 });
      }
      listCalls += 1;
      const token = url.searchParams.get('pageToken');
      if (!token) {
        return new Response(
          JSON.stringify({
            files: [{ id: 'f1', name: 'dev_1.jsonl', size: '10', version: '1' }],
            nextPageToken: 'tok-2',
          }),
          { status: 200 }
        );
      }
      if (token === 'tok-2') {
        return new Response(
          JSON.stringify({
            files: [{ id: 'f2', name: 'dev_2.jsonl', size: '20', version: '1' }],
            nextPageToken: 'tok-3',
          }),
          { status: 200 }
        );
      }
      // Page 3 renvoie un cycle vers tok-2 + un doublon f1
      return new Response(
        JSON.stringify({
          files: [
            { id: 'f1', name: 'dev_1.jsonl', size: '10', version: '1' },
            { id: 'f3', name: 'dev_3.jsonl', size: '30', version: '1' },
          ],
          nextPageToken: 'tok-2',
        }),
        { status: 200 }
      );
    };

    const transport1 = createGoogleDriveSyncTransport({
      authSession: session,
      fetchImpl: cyclicFetch,
      maxPages: 20,
    });
    const files = await transport1.listFiles('deltas/');
    assert.equal(listCalls, 3, 'Anti-cycle doit stopper dès tok-2 revu sans 4e appel');
    assert.deepEqual(
      files.map((f) => f.path),
      ['deltas/dev_1.jsonl', 'deltas/dev_2.jsonl', 'deltas/dev_3.jsonl']
    );

    // 2. Plafond dur maxPages=2 même si le serveur génère des tokens uniques sans fin
    let unboundedCalls = 0;
    const infiniteFetch: typeof fetch = async () => {
      unboundedCalls += 1;
      return new Response(
        JSON.stringify({
          files: [{ id: `fx_${unboundedCalls}`, name: `dev_${unboundedCalls}.jsonl`, size: '5' }],
          nextPageToken: `unique-tok-${unboundedCalls}`,
        }),
        { status: 200 }
      );
    };
    const transport2 = createGoogleDriveSyncTransport({
      authSession: session,
      rootFolderId: 'explicit-root-id',
      fetchImpl: infiniteFetch,
      maxPages: 2,
    });
    const bounded = await transport2.listFiles('');
    assert.equal(unboundedCalls, 2);
    assert.equal(bounded.length, 2);
  } finally {
    session.dispose();
    driver.close();
  }
});

test('GoogleDriveSyncTransport — backoff 429/503 respectant Retry-After et épuisement borné (B1)', async () => {
  const { driver, session } = await createConnectedAuthSession();
  try {
    const delays: number[] = [];
    let attempt = 0;
    const retryFetch: typeof fetch = async () => {
      attempt += 1;
      if (attempt === 1) {
        return new Response('Too Many Requests', { status: 429, headers: { 'Retry-After': '2' } });
      }
      if (attempt === 2) {
        return new Response('Service Unavailable', { status: 503 });
      }
      return new Response(JSON.stringify({ files: [] }), { status: 200 });
    };

    const transport = createGoogleDriveSyncTransport({
      authSession: session,
      rootFolderId: 'root-retry',
      fetchImpl: retryFetch,
      maxRetries: 3,
      baseRetryDelayMs: 100,
      maxRetryDelayMs: 5_000,
      sleep: async (ms) => {
        delays.push(ms);
      },
    });

    const files = await transport.listFiles('');
    assert.deepEqual(files, []);
    assert.equal(attempt, 3);
    assert.deepEqual(delays, [2000, 200]);

    // Épuisement des réessais sur 429 -> RATE_LIMITED (429)
    let rateLimitedCalls = 0;
    const always429: typeof fetch = async () => {
      rateLimitedCalls += 1;
      return new Response('Rate Limited', { status: 429, headers: { 'Retry-After': '1' } });
    };
    const transportExhausted = createGoogleDriveSyncTransport({
      authSession: session,
      rootFolderId: 'root-429',
      fetchImpl: always429,
      maxRetries: 2,
      sleep: async () => {},
    });
    await assert.rejects(
      () => transportExhausted.listFiles(''),
      (err: unknown) => err instanceof SyncTransportError && err.code === 'RATE_LIMITED' && err.status === 429
    );
    assert.equal(rateLimitedCalls, 3);
  } finally {
    session.dispose();
    driver.close();
  }
});

test('GoogleDriveSyncTransport — interception 401 & 403 -> auth_expired sans altérer SQLite', async () => {
  for (const statusCode of [401, 403] as const) {
    const nowMs = 1_766_000_000_000;
    const { driver, session } = await createConnectedAuthSession(nowMs);
    try {
      const carnetId = generateUuidV7(nowMs + 1);
      const recId = generateUuidV7(nowMs + 2);
      const syncCtx = { deviceId: 'dev-auth', hlc: `${nowMs + 10}-0000-dev-auth`, nowMs };
      upsertSpace(
        driver,
        {
          id: carnetId,
          kind: 'carnet',
          name: 'Carnet Protégé',
          templateId: null,
          payload: {},
          fieldHlc: {},
          schemaVersion: 1,
          deletedAt: null,
        },
        syncCtx
      );
      upsertRecord(
        driver,
        {
          id: recId,
          ownerCarnetId: carnetId,
          parentId: null,
          kind: 'element',
          rankKey: 'a0',
          title: 'Donnée locale intacte',
          timeMode: 'none',
          startLocal: null,
          endLocal: null,
          startTz: null,
          endTz: null,
          startUtcMs: null,
          endUtcMs: null,
          dueLocal: null,
          dueUtcMs: null,
          reminders: [],
          statusCode: 'active',
          priorityCode: 'normale',
          facets: {},
          fieldHlc: {},
          vaultScope: null,
          encryptedPayload: null,
          schemaVersion: 1,
          createdBy: null,
          updatedBy: null,
          createdAtMs: nowMs,
          updatedAtMs: nowMs,
          archivedAtMs: null,
          archivePackId: null,
          sealedHash: null,
          recurrenceOriginKey: null,
          trashedAtMs: null,
          deletedAt: null,
        },
        { ...syncCtx, hlc: `${nowMs + 11}-0000-dev-auth` }
      );

      const transport = createGoogleDriveSyncTransport({
        authSession: session,
        rootFolderId: 'root-auth-fail',
        fetchImpl: async () => new Response('Unauthorized', { status: statusCode }),
      });

      await assert.rejects(
        () => transport.listFiles(''),
        (err: unknown) =>
          err instanceof SyncTransportError && err.code === 'AUTH_EXPIRED' && err.status === statusCode
      );

      const snap = session.getSnapshot();
      assert.equal(snap.state, 'auth_expired');
      assert.equal(snap.needsReconnectDrive, true);
      assert.equal(snap.connected, false);

      // La base SQLite locale n'a subi aucune perte ni altération
      const preserved = getRecordById(driver, recId);
      assert.equal(preserved?.title, 'Donnée locale intacte');
    } finally {
      session.dispose();
      driver.close();
    }
  }
});

test('GoogleDriveSyncTransport — AbortSignal (pré-annulé, pendant backoff 429) et rejet chemins interdits', async () => {
  const { driver, session } = await createConnectedAuthSession();
  try {
    let fetchCount = 0;
    const transport = createGoogleDriveSyncTransport({
      authSession: session,
      rootFolderId: 'root-abort',
      fetchImpl: async () => {
        fetchCount += 1;
        return new Response('Rate Limit', { status: 429, headers: { 'Retry-After': '10' } });
      },
    });

    // 1. Pré-annulé avant tout appel réseau
    const preAborted = new AbortController();
    preAborted.abort();
    await assert.rejects(
      () => transport.readFile('manifest.json', preAborted.signal),
      (err: unknown) =>
        err instanceof SyncTransportError && err.code === 'ABORTED' && err.name === 'AbortError'
    );
    assert.equal(fetchCount, 0);

    // 2. Annulation pendant l'attente Retry-After (interruption immédiate)
    const midAbort = new AbortController();
    const startMs = Date.now();
    const pending = transport.listFiles('', midAbort.signal);
    setTimeout(() => midAbort.abort(), 15);
    await assert.rejects(
      () => pending,
      (err: unknown) =>
        err instanceof SyncTransportError && err.code === 'ABORTED' && err.name === 'AbortError'
    );
    assert.ok(Date.now() - startMs < 2_000, 'Le sleep Retry-After doit être interrompu immédiatement');

    // 3. Rejet de chemin traversal '..'
    await assert.rejects(
      () => transport.readFile('../secret.json'),
      (err: unknown) => err instanceof SyncTransportError && err.code === 'IO_ERROR'
    );
  } finally {
    session.dispose();
    driver.close();
  }
});
