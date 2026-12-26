/**
 * @file src/__tests__/shareChannels.test.ts
 * @description Tests unitaires du moteur pur de partage multi-canaux (`src/compute/shareChannels.ts`) :
 *   - `buildSmsUri` multi-OS (`&body=` iOS vs `?body=` Android/Desktop) ;
 *   - borne stricte `1 500` vs `1 501` caractères URI encodés sans troncature silencieuse ;
 *   - `detectShareCapabilities` (`navigator.share`, `canShare({ files })`) & `detectSharePlatform` ;
 *   - zéro réseau social public (8 canaux directs uniquement) ;
 *   - `formatRecordsForShare` (défaut `Titres + Dates`, dates locales sans dérive UTC, entrée vide) ;
 *   - garde Fail-Closed `isVaultScoped`.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DIRECT_SHARE_CHANNEL_IDS,
  MAX_SHARE_URI_ENCODED_CHARS,
  buildAllShareChannelPlans,
  buildShareChannelPlan,
  buildSmsUri,
  canShareFilesWithNavigator,
  createShareChannelAdapter,
  detectShareCapabilities,
  detectSharePlatform,
  formatLocalIsoDateForShare,
  formatRecordsForShare,
  type ShareNavigatorLike,
} from '../compute/shareChannels.ts';

test('buildSmsUri — adapte le séparateur &body= (iOS) vs ?body= (Android/Desktop)', () => {
  const iosUri = buildSmsUri('+33 6 12 34 56 78', 'Bonjour Cami !', 'ios');
  assert.equal(iosUri, 'sms:+33612345678&body=Bonjour%20Cami%20!');

  const androidUri = buildSmsUri('+33 6 12 34 56 78', 'Bonjour Cami !', 'android');
  assert.equal(androidUri, 'sms:+33612345678?body=Bonjour%20Cami%20!');

  const desktopUri = buildSmsUri('0612345678', 'Test 100%', 'desktop');
  assert.equal(desktopUri, 'sms:0612345678?body=Test%20100%25');

  assert.equal(buildSmsUri('', 'Sans numéro', 'ios'), 'sms:&body=Sans%20num%C3%A9ro');
  assert.equal(buildSmsUri('', 'Sans numéro', 'android'), 'sms:?body=Sans%20num%C3%A9ro');
  assert.equal(buildSmsUri('+33612345678', '', 'ios'), 'sms:+33612345678');
  assert.equal(buildSmsUri('', '', 'desktop'), 'sms:');
});

test('detectSharePlatform & detectShareCapabilities — OS et canShare({ files }) sans DOM', () => {
  assert.equal(
    detectSharePlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X)'),
    'ios',
  );
  assert.equal(
    detectSharePlatform('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)'),
    'ios',
  );
  assert.equal(
    detectSharePlatform('Mozilla/5.0 (Linux; Android 14; Pixel 8)'),
    'android',
  );
  assert.equal(
    detectSharePlatform('Mozilla/5.0 (X11; Linux x86_64)'),
    'desktop',
  );
  assert.equal(detectSharePlatform(''), 'desktop');

  const fullNav: ShareNavigatorLike = {
    userAgent: 'Mozilla/5.0 (Linux; Android 14)',
    share: async () => undefined,
    canShare: (data) => Array.isArray(data?.files) && data.files.length > 0,
  };
  const capsFull = detectShareCapabilities(fullNav);
  assert.equal(capsFull.platform, 'android');
  assert.equal(capsFull.canUseNativeShare, true);
  assert.equal(capsFull.canShareFiles, true);

  const noFilesNav: ShareNavigatorLike = {
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)',
    share: async () => undefined,
    canShare: () => false,
  };
  const capsNoFiles = detectShareCapabilities(noFilesNav);
  assert.equal(capsNoFiles.platform, 'ios');
  assert.equal(capsNoFiles.canUseNativeShare, true);
  assert.equal(capsNoFiles.canShareFiles, false);

  const throwingNav: ShareNavigatorLike = {
    userAgent: 'Desktop',
    share: async () => undefined,
    canShare: () => {
      throw new Error('NotAllowedError');
    },
  };
  assert.equal(detectShareCapabilities(throwingNav).canShareFiles, false);
  assert.equal(canShareFilesWithNavigator([], fullNav), false);
  assert.equal(detectShareCapabilities(null).canUseNativeShare, false);
});

test('Seuil 1 500 vs 1 501 caractères URI encodés — zéro troncature silencieuse', () => {
  assert.equal(MAX_SHARE_URI_ENCODED_CHARS, 1_500);

  // `https://wa.me/?text=` mesure exactement 20 caractères.
  const waPrefixLength = 'https://wa.me/?text='.length;
  const exactText = 'a'.repeat(MAX_SHARE_URI_ENCODED_CHARS - waPrefixLength);
  const planAt1500 = buildShareChannelPlan({
    channel: 'whatsapp',
    text: exactText,
    isVaultScoped: false,
  });
  assert.equal(planAt1500.encodedUriLength, 1_500);
  assert.equal(planAt1500.exceedsUriLimit, false);
  assert.equal(planAt1500.requiresCopyFallback, false);
  assert.equal(planAt1500.available, true);
  assert.equal(planAt1500.uri, `https://wa.me/?text=${exactText}`);

  const overText = 'a'.repeat(MAX_SHARE_URI_ENCODED_CHARS - waPrefixLength + 1);
  const planAt1501 = buildShareChannelPlan({
    channel: 'whatsapp',
    text: overText,
    isVaultScoped: false,
  });
  assert.equal(planAt1501.encodedUriLength, 1_501);
  assert.equal(planAt1501.exceedsUriLimit, true);
  assert.equal(planAt1501.requiresCopyFallback, true);
  assert.equal(planAt1501.available, false);
  assert.equal(planAt1501.uri, null);
  assert.equal(planAt1501.text, overText);

  // Le canal 'copy' reste disponible sans troncature même au-delà de 1 500 caractères.
  const copyPlanLong = buildShareChannelPlan({
    channel: 'copy',
    text: overText,
    isVaultScoped: false,
  });
  assert.equal(copyPlanLong.available, true);
  assert.equal(copyPlanLong.exceedsUriLimit, false);
  assert.equal(copyPlanLong.uri, null);
  assert.equal(copyPlanLong.text.length, overText.length);
});

test('Canaux directs uniquement — zéro réseau public et Fail-Closed isVaultScoped', () => {
  assert.deepEqual(DIRECT_SHARE_CHANNEL_IDS, [
    'native',
    'copy',
    'email',
    'sms',
    'whatsapp',
    'telegram',
    'signal',
    'messenger',
  ]);

  const nav: ShareNavigatorLike = {
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4)',
    share: async () => undefined,
  };
  const plans = buildAllShareChannelPlans(
    {
      text: 'Rendez-vous dentiste',
      title: 'Carnet perso',
      subject: 'Partage Carnet',
      isVaultScoped: false,
    },
    nav,
  );

  assert.equal(plans.length, 8);
  const forbiddenPublicHosts = ['twitter.com', 'x.com', 'facebook.com/sharer', 'linkedin.com', 'reddit.com'];
  for (const plan of plans) {
    if (plan.uri) {
      for (const host of forbiddenPublicHosts) {
        assert.equal(plan.uri.includes(host), false, `Réseau public interdit : ${host}`);
      }
    }
  }

  const smsPlan = plans.find((p) => p.channel === 'sms');
  assert.ok(smsPlan?.uri?.startsWith('sms:&body='));
  const emailPlan = plans.find((p) => p.channel === 'email');
  assert.ok(emailPlan?.uri?.startsWith('mailto:?subject='));

  // Garde Fail-Closed isVaultScoped = true
  const vaultPlans = buildAllShareChannelPlans(
    {
      text: 'Donnée secrète coffre-fort',
      isVaultScoped: true,
    },
    nav,
  );
  for (const plan of vaultPlans) {
    assert.equal(plan.isVaultScoped, true);
    assert.equal(plan.available, false);
    assert.equal(plan.uri, null);
  }
});

test('formatRecordsForShare & entrée vide — défaut Titres + Dates locales sans dérive UTC', () => {
  assert.equal(formatRecordsForShare([]), '');
  assert.equal(formatLocalIsoDateForShare('2026-01-01'), '01/01/2026');
  assert.equal(formatLocalIsoDateForShare('2026-03-29T02:30:00'), '29/03/2026 02:30');
  assert.equal(formatLocalIsoDateForShare('date-invalide'), '');

  const formattedDefault = formatRecordsForShare([
    {
      title: 'Déclaration fiscale',
      startLocal: '2026-05-01',
      dueLocal: '2026-05-15',
      statusCode: 'active',
      priorityCode: 'urgent',
      facets: {
        core: {
          description: 'Préparer les justificatifs',
          notes: 'Code secret 9999',
        },
      },
    },
  ]);

  assert.equal(formattedDefault.includes('Déclaration fiscale'), true);
  assert.equal(formattedDefault.includes('01/05/2026'), true);
  assert.equal(formattedDefault.includes('15/05/2026'), true);
  // Description et notes privées exclues par défaut
  assert.equal(formattedDefault.includes('Préparer les justificatifs'), false);
  assert.equal(formattedDefault.includes('Code secret 9999'), false);

  const formattedWithExtras = formatRecordsForShare(
    [
      {
        title: 'Réunion',
        startLocal: '2026-06-10T09:00',
        endLocal: '2026-06-10T10:30',
        facets: {
          core: {
            description: 'Ordre du jour',
            notes: 'Note privée',
          },
        },
      },
    ],
    {
      includeTitles: true,
      includeDates: true,
      includeDescriptions: true,
      includeNotes: true,
    },
  );
  assert.equal(formattedWithExtras.includes('10/06/2026 09:00 -> 10/06/2026 10:30'), true);
  assert.equal(formattedWithExtras.includes('Ordre du jour'), true);
  assert.equal(formattedWithExtras.includes('Note privée'), true);

  // Entrée texte vide dans buildShareChannelPlan
  const emptyPlan = buildShareChannelPlan({
    channel: 'email',
    text: '   ',
    isVaultScoped: false,
  });
  assert.equal(emptyPlan.available, false);
  assert.equal(emptyPlan.uri, null);
  assert.equal(emptyPlan.exceedsUriLimit, false);
});

test('createShareChannelAdapter — expose un contrat complet conforme à ShareChannelAdapter', () => {
  const adapter = createShareChannelAdapter({
    userAgent: 'Mozilla/5.0 (Android 14)',
    share: async () => undefined,
    canShare: (d) => Array.isArray(d?.files) && d.files.length > 0,
  });

  assert.equal(adapter.detectPlatform(), 'android');
  assert.equal(adapter.canUseNativeShare(), true);
  const sms = adapter.buildChannelUri({
    channel: 'sms',
    text: 'Test adaptateur',
    isVaultScoped: false,
  });
  assert.equal(sms.uri, 'sms:?body=Test%20adaptateur');
  assert.equal(adapter.buildPlans({ text: 'Test', isVaultScoped: false }).length, 8);
});
