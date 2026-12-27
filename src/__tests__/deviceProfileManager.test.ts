/**
 * @file src/__tests__/deviceProfileManager.test.ts
 * @description Tests réels `node:sqlite` du gestionnaire de profils `Solution 2` (`4.1d.6`) :
 *   - unicité `shortCode` 4 car. hors `0/O/1/I` et boucle bornée anti-collision infinie ;
 *   - allowlist stricte & filtrage négatif anti-fuite de secrets / OAuth / `sync_device_id` ;
 *   - détection OPFS vierge après 1re synchro (`detectAvailableProfilesForRecovery`) ;
 *   - *Reprendre* vs *Copier* prouvant que `sync_device_id` reste strictement neuf et distinct ;
 *   - suppression par tombstone `null` Niveau 2 propagée en HLC (`sync_journal` + `hlcFieldMerger`).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import type { JsonValue, UUIDv7 } from '../contracts/core.ts';
import type { CanonicalSpace } from '../contracts/store.ts';
import { createHlcClock } from '../compute/hlc.ts';
import { generateUuidV7, isValidUuidV7 } from '../compute/uuidv7.ts';
import { initializeCanonicalDatabase } from '../data-engine/schemaDdl.ts';
import { mergeFieldMapsWithHlc } from '../data-engine/hlcFieldMerger.ts';
import {
  deleteSpaceTombstone, getDeviceKv, getSpaceById, listSpacesByKind, setDeviceKv, upsertSpace,
} from '../data-engine/spacesRepository.ts';
import { readSyncOpsSince } from '../data-engine/syncJournalWriter.ts';
import { createCommandBus, type CommandBusDataPort } from '../kernel/commandBus.ts';
import { createEntitlementGate } from '../kernel/entitlementGate.ts';
import { createQueryBus } from '../kernel/queryAndUiBus.ts';
import { createUserContext } from '../kernel/userContext.ts';
import {
  ACTIVE_DEVICE_PROFILE_KV_KEY,
  APP_GLOBAL_PREFERENCES_ID,
  DEVICE_PROFILES_MAP_KEY,
  SHORT_CODE_ALPHABET,
  SYNC_DEVICE_ID_KV_KEY,
  createDeviceProfileManager,
  generateShortCode,
  isForbiddenProfileKey,
  isValidShortCode,
  sanitizeComfortPrefs,
  type ComfortDevicePrefs,
} from '../kernel/deviceProfileManager.ts';
import { NodeSqliteTestDriver } from './helpers/nodeSqliteTestDriver.ts';

function createRealDeviceHarness(initialNowMs = 1_760_000_000_000) {
  let clockMs = initialNowMs;
  const driver = new NodeSqliteTestDriver(':memory:');
  initializeCanonicalDatabase(driver);
  const localDeviceId = generateUuidV7(clockMs);
  const hlcClock = createHlcClock(localDeviceId, () => clockMs);
  const ctx = () => ({ hlc: hlcClock.tick(), deviceId: localDeviceId, nowMs: clockMs });

  const appliedPrefs: ComfortDevicePrefs[] = [];

  const dataPort: CommandBusDataPort = {
    getRecord: async () => ({ record: null }),
    getSpace: async (id, includeDeleted) => ({ space: getSpaceById(driver, id, { includeDeleted }) }),
    listSpaces: async (kind, includeDeleted) => ({
      spaces: kind ? listSpacesByKind(driver, kind, { includeDeleted }) : [],
    }),
    queryRecords: async () => ({ page: { items: [], totalCount: 0, hasMore: false, nextOffset: null } }),
    queryLinks: async () => ({ links: [], incomingCount: 0 }),
    upsertRecord: async () => { throw new Error('Non utilisé'); },
    upsertSpace: async (space, opts) => {
      const saved = upsertSpace(driver, space, ctx(), opts);
      return { spaceId: saved.id, hlc: saved.hlcUpdated };
    },
    upsertLink: async () => { throw new Error('Non utilisé'); },
    deleteTombstone: async (table, id) => {
      if (table === 'spaces') deleteSpaceTombstone(driver, id, ctx());
      return { entityId: id };
    },
    purgeBriqueFacet: async () => ({ purgedCount: 0 }),
    deleteCarnetZeroTrace: async (carnetId) => ({
      carnetId, deletedRecordsCount: 0, deletedLinksCount: 0,
    }),
  };

  const userContext = createUserContext();
  const entitlementGate = createEntitlementGate();
  const commandBus = createCommandBus({ dataPort, userContext, entitlementGate, now: () => clockMs });
  const queryBus = createQueryBus({ dataPort });

  const manager = createDeviceProfileManager({
    commandBus,
    queryBus,
    getDeviceKv: (key) => getDeviceKv<JsonValue>(driver, key),
    setDeviceKv: (key, val) => setDeviceKv(driver, key, val, clockMs),
    now: () => clockMs,
    onApplyComfortPrefs: (prefs) => { appliedPrefs.push(prefs); },
  });

  return {
    driver,
    manager,
    appliedPrefs,
    advanceClock: (ms: number) => { clockMs += ms; },
    getSpace: () => getSpaceById(driver, APP_GLOBAL_PREFERENCES_ID),
    getSyncOps: () => readSyncOpsSince(driver, '', { limit: 100 }),
    close: () => driver.close(),
  };
}

function seedRemoteGlobalProfiles(
  driver: NodeSqliteTestDriver,
  profiles: Record<string, JsonValue>,
  remoteDeviceId: UUIDv7,
  nowMs: number
): CanonicalSpace {
  const clock = createHlcClock(remoteDeviceId, () => nowMs);
  return upsertSpace(
    driver,
    {
      id: APP_GLOBAL_PREFERENCES_ID,
      kind: 'app_global_preferences',
      name: APP_GLOBAL_PREFERENCES_ID,
      payload: { theme: 'forest', [DEVICE_PROFILES_MAP_KEY]: profiles },
    },
    { hlc: clock.tick(), deviceId: remoteDeviceId, nowMs, skipSyncJournal: true }
  );
}

test('shortCode — 4 caractères uniques sans 0/O/1/I et gestion collision bornée', () => {
  const seen = new Set<string>();
  for (let i = 0; i < 200; i += 1) {
    const code = generateShortCode(seen);
    assert.equal(code.length, 4);
    assert.equal(isValidShortCode(code), true);
    assert.equal(/[0O1I]/.test(code), false, `Caractère ambigu détecté dans ${code}`);
    for (const ch of code) {
      assert.equal(SHORT_CODE_ALPHABET.includes(ch), true);
    }
    assert.equal(seen.has(code), false);
    seen.add(code);
  }

  let calls = 0;
  const deduped = generateShortCode(new Set(['2222']), () => {
    calls += 1;
    return calls === 1 ? new Uint8Array([0, 0, 0, 0]) : new Uint8Array([1, 2, 3, 4]);
  });
  assert.equal(deduped, '3456');
  assert.equal(calls, 2);

  assert.throws(
    () => generateShortCode(new Set(['2222']), () => new Uint8Array([0, 0, 0, 0])),
    /code court unique/i
  );
});

test('allowlist & filtrage négatif — aucune fuite de secret, OAuth, curseur ou sync_device_id', async () => {
  const h = createRealDeviceHarness();
  try {
    for (const badKey of [
      'deviceId', 'sync_device_id', 'activeUserId', 'oauth', 'access_token', 'refreshToken',
      'gdrive_session_enc', 'apiKey', 'private_key', 'sync_cursors', 'devMode', 'devTierSim',
      'sensorConsents', 'osPermissions', 'notificationPermission', 'code_verifier',
    ]) {
      assert.equal(isForbiddenProfileKey(badKey), true, `Clé interdite non détectée : ${badKey}`);
    }

    const polluted: Record<string, unknown> = {
      density: 'compact',
      zoomPrefs: {
        dataScalePct: 120,
        uiScalePct: 105,
        pinchEnabled: false,
        access_token: 'SECRET_OAUTH_NESTED',
        sync_device_id: 'LEAK_SYNC_ID',
      },
      buttonLabelMode: 'icon_only',
      showUnsecuredBadge: false,
      calendarMonthPrefs: {
        heightMode: 'weighted_month',
        maxItemsPerCell: 6,
        zoomPct: 110,
        apiKey: 'SECRET_API_KEY_NESTED',
      },
      mapProvider: 'google',
      interactiveEntitiesHeuristicEnabled: false,
      deviceId: 'BAD_DEVICE_ID',
      sync_device_id: 'BAD_SYNC_DEVICE_ID',
      activeUserId: 'BAD_USER_ID',
      oauth: { access_token: 'TOKEN_123', refresh_token: 'REFRESH_456' },
      gdrive_session_enc: 'ENC_BLOB',
      apiKey: 'AIzaSECRET',
      sync_cursors: { gdrive: 'cursor-99' },
      devMode: true,
      devTierSim: 'expert',
      sensorConsents: { geolocation: true },
      osPermissions: { notifications: 'granted' },
      unknownFutureKey: 'SHOULD_BE_DROPPED',
    };

    const sanitized = sanitizeComfortPrefs(polluted);
    assert.deepEqual(sanitized, {
      density: 'compact',
      zoomPrefs: { dataScalePct: 120, uiScalePct: 105, pinchEnabled: false },
      buttonLabelMode: 'icon_only',
      showUnsecuredBadge: false,
      calendarMonthPrefs: { heightMode: 'weighted_month', maxItemsPerCell: 6, zoomPct: 110 },
      mapProvider: 'google',
      interactiveEntitiesHeuristicEnabled: false,
    });

    const created = await h.manager.ensureActiveDeviceProfile('PC Bureau');
    await h.manager.saveActiveProfilePrefs(polluted);
    const spaceJson = JSON.stringify(h.getSpace()?.payload ?? {});
    const opsJson = JSON.stringify(h.getSyncOps());
    for (const secret of [
      'SECRET_OAUTH_NESTED', 'LEAK_SYNC_ID', 'SECRET_API_KEY_NESTED', 'BAD_DEVICE_ID',
      'BAD_SYNC_DEVICE_ID', 'BAD_USER_ID', 'TOKEN_123', 'REFRESH_456', 'ENC_BLOB',
      'AIzaSECRET', 'cursor-99', 'sensorConsents', 'osPermissions', 'devTierSim', 'devMode',
      created.syncDeviceId,
    ]) {
      assert.equal(spaceJson.includes(secret), false, `Fuite détectée dans spaces.payload : ${secret}`);
      assert.equal(opsJson.includes(secret), false, `Fuite détectée dans sync_journal : ${secret}`);
    }
    assert.equal(h.appliedPrefs.length, 1);
    assert.equal(h.appliedPrefs[0].density, 'compact');
  } finally {
    h.close();
  }
});

test('OPFS vierge — détection après 1re synchro, reprise vs copie avec sync_device_id distinct', async () => {
  const remoteSyncId = generateUuidV7(1_750_000_000_000);
  const remoteProfileId = generateUuidV7(1_750_000_000_100);
  const h = createRealDeviceHarness(1_760_000_010_000);
  try {
    seedRemoteGlobalProfiles(
      h.driver,
      {
        [remoteProfileId]: {
          deviceProfileId: remoteProfileId,
          shortCode: 'AB3K',
          deviceName: 'Tablette Salon',
          updatedAtMs: 1_750_000_000_200,
          prefs: {
            density: 'comfort',
            zoomPrefs: { dataScalePct: 115, uiScalePct: 110, pinchEnabled: true },
            mapProvider: 'apple',
            access_token: 'REMOTE_POLLUTED_SECRET',
          },
        },
      },
      remoteSyncId,
      1_750_000_000_200
    );

    const detected = await h.manager.detectAvailableProfilesForRecovery();
    assert.equal(detected.isFreshOpfs, true);
    assert.equal(detected.activeProfileId, null);
    assert.equal(isValidUuidV7(detected.syncDeviceId), true);
    assert.notEqual(detected.syncDeviceId, remoteSyncId);
    assert.notEqual(detected.syncDeviceId, remoteProfileId);
    assert.equal(detected.availableProfiles.length, 1);
    assert.equal(JSON.stringify(detected.availableProfiles[0]).includes('REMOTE_POLLUTED_SECRET'), false);

    // 1) Action « Reprendre ce profil » : adopte deviceProfileId + confort, garde sync_device_id neuf
    const resumed = await h.manager.resumeDeviceProfile(remoteProfileId);
    assert.equal(resumed.created, false);
    assert.equal(resumed.syncDeviceId, detected.syncDeviceId);
    assert.notEqual(resumed.syncDeviceId, remoteSyncId);
    assert.equal(resumed.profile.deviceProfileId, remoteProfileId);
    assert.equal(resumed.profile.shortCode, 'AB3K');
    assert.equal(getDeviceKv<string>(h.driver, SYNC_DEVICE_ID_KV_KEY), detected.syncDeviceId);
    assert.equal(getDeviceKv<string>(h.driver, ACTIVE_DEVICE_PROFILE_KV_KEY), remoteProfileId);
    assert.equal((await h.manager.detectAvailableProfilesForRecovery()).isFreshOpfs, false);

    // 2) Action « Copier ces réglages pour ce nouvel appareil » : nouveau deviceProfileId + shortCode
    h.advanceClock(1_000);
    const copied = await h.manager.copyDeviceProfileForNewDevice(remoteProfileId, 'Téléphone Travail');
    assert.equal(copied.created, true);
    assert.equal(copied.syncDeviceId, detected.syncDeviceId);
    assert.notEqual(copied.profile.deviceProfileId, remoteProfileId);
    assert.notEqual(copied.profile.deviceProfileId, copied.syncDeviceId);
    assert.notEqual(copied.profile.shortCode, 'AB3K');
    assert.equal(isValidShortCode(copied.profile.shortCode), true);
    assert.equal(copied.profile.deviceName, 'Téléphone Travail');
    assert.equal(copied.profile.prefs.density, 'comfort');
    assert.equal(copied.profile.prefs.mapProvider, 'apple');
    assert.equal(getDeviceKv<string>(h.driver, ACTIVE_DEVICE_PROFILE_KV_KEY), copied.profile.deviceProfileId);

    // Le profil source reste intact dans la map globale
    const listed = await h.manager.listRemoteDeviceProfiles();
    assert.equal(listed.length, 2);
    assert.equal(listed.some((p) => p.deviceProfileId === remoteProfileId && p.shortCode === 'AB3K'), true);
    assert.equal(h.getSpace()?.payload.theme, 'forest', 'Les autres préférences globales doivent être préservées');
  } finally {
    h.close();
  }
});

test('suppression par tombstone null Niveau 2 & renommage / validation négative', async () => {
  const h = createRealDeviceHarness(1_760_000_020_000);
  try {
    const first = await h.manager.ensureActiveDeviceProfile('Ordinateur Portable', { density: 'normal' });
    assert.equal(first.created, true);
    assert.notEqual(first.syncDeviceId, first.profile.deviceProfileId);

    await assert.rejects(() => h.manager.renameActiveDeviceProfile('   '), /vide/i);
    h.advanceClock(500);
    const renamed = await h.manager.renameActiveDeviceProfile('  Mon   PC  ');
    assert.equal(renamed.deviceName, 'Mon PC');

    // Crée un profil frère à conserver
    h.advanceClock(500);
    const sibling = await h.manager.copyDeviceProfileForNewDevice(first.profile.deviceProfileId);
    assert.equal(sibling.profile.deviceName, 'Mon PC (copie)');

    // Supprime le profil initial via tombstone null Niveau 2
    h.advanceClock(500);
    const deleted = await h.manager.deleteDeviceProfile(first.profile.deviceProfileId);
    assert.equal(deleted, true);

    const ops = h.getSyncOps();
    const tombKey = `payload.${DEVICE_PROFILES_MAP_KEY}.${first.profile.deviceProfileId}`;
    const tombOp = [...ops].reverse().find((op) => tombKey in op.patch);
    assert.ok(tombOp, 'Une opération sync_journal Niveau 2 doit porter le tombstone null');
    assert.equal(tombOp.patch[tombKey], null);

    // Vérifie la propagation CRDT HLC Niveau 2 sur un second appareil contenant encore les 2 profils
    const peerSpace = {
      payload: {
        theme: 'dark',
        [DEVICE_PROFILES_MAP_KEY]: {
          [first.profile.deviceProfileId]: first.profile,
          [sibling.profile.deviceProfileId]: sibling.profile,
        },
      },
    };
    const mergedPeer = mergeFieldMapsWithHlc(
      peerSpace as unknown as Record<string, JsonValue>,
      {},
      tombOp.patch,
      tombOp.hlc
    );
    const peerMap = (mergedPeer.merged.payload as Record<string, Record<string, JsonValue>>)[DEVICE_PROFILES_MAP_KEY];
    assert.equal(first.profile.deviceProfileId in peerMap, false, 'Le tombstone null doit retirer le profil');
    assert.equal(sibling.profile.deviceProfileId in peerMap, true, 'Le profil frère doit rester intact');

    // Supprimer une 2e fois est un no-op sans bruit dans sync_journal
    const countBefore = h.getSyncOps().length;
    assert.equal(await h.manager.deleteDeviceProfile(first.profile.deviceProfileId), false);
    assert.equal(h.getSyncOps().length, countBefore);

    // Supprimer le profil actif efface active_device_profile_id mais conserve sync_device_id
    assert.equal(await h.manager.deleteDeviceProfile(sibling.profile.deviceProfileId), true);
    assert.equal(getDeviceKv<string | null>(h.driver, ACTIVE_DEVICE_PROFILE_KV_KEY), null);
    assert.equal(getDeviceKv<string>(h.driver, SYNC_DEVICE_ID_KV_KEY), first.syncDeviceId);
    assert.equal((await h.manager.listRemoteDeviceProfiles()).length, 0);
  } finally {
    h.close();
  }
});
