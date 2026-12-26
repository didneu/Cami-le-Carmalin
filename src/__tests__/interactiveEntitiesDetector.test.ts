/**
 * @file src/__tests__/interactiveEntitiesDetector.test.ts
 * @description Tests unitaires du détecteur 6 langues anti-faux-positifs, de l'allowlist URI,
 *   de `buildMapUri` (`isVaultScoped` Fail-Closed) et du générateur `vCard 3.0` (`<= 75` o UTF-8).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALLOWED_ACTION_SCHEMES,
  MAX_ENTITY_SCAN_LENGTH,
  buildMapUri,
  detectInteractiveEntities,
  validateSafeActionUri,
} from '../compute/interactiveEntitiesDetector.ts';
import {
  VCARD_CRLF,
  VCARD_MAX_LINE_OCTETS,
  buildVCard30,
  escapeVCardValue,
  foldVCardLine,
} from '../compute/vcard30Builder.ts';

const ENCODER = new TextEncoder();

test('Allowlist URI — accepte les 6 schémas sûrs et rejette tout schéma interdit', () => {
  assert.deepEqual(
    [...ALLOWED_ACTION_SCHEMES].sort(),
    ['geo:', 'http:', 'https:', 'mailto:', 'sms:', 'tel:']
  );

  assert.equal(validateSafeActionUri('https://example.org/doc?a=1'), 'https://example.org/doc?a=1');
  assert.equal(validateSafeActionUri('http://example.org'), 'http://example.org/');
  assert.equal(validateSafeActionUri('mailto:jean@example.org'), 'mailto:jean@example.org');
  assert.equal(validateSafeActionUri('tel:+33612345678'), 'tel:+33612345678');
  assert.equal(validateSafeActionUri('sms:+33612345678?body=Bonjour'), 'sms:+33612345678?body=Bonjour');
  assert.equal(validateSafeActionUri('geo:48.8566,2.3522'), 'geo:48.8566,2.3522');

  const scriptScheme = ['java', 'script:'].join('');
  const forbiddenUris = [
    `${scriptScheme}alert(1)`,
    `  ${scriptScheme.toUpperCase()}void(0)`,
    'data:text/html,<svg onload=1>',
    'file:///etc/passwd',
    'vbscript:msgbox(1)',
    'ftp://example.org/file.zip',
    'blob:https://example.org/123',
    'https://example.org/\nHeader',
    'https://example.org/bad path',
    'example.org',
    '',
    '   ',
    'tel:',
    'mailto:   ',
  ];
  for (const bad of forbiddenUris) {
    assert.equal(validateSafeActionUri(bad), null, `URI interdite non rejetée : ${bad}`);
  }

  // Garde Fail-Closed coffre-fort
  assert.equal(validateSafeActionUri('https://example.org', { isVaultScoped: true }), null);
  assert.equal(validateSafeActionUri('tel:+33612345678', { isVaultScoped: true }), null);
});

test('buildMapUri — génère les 3 fournisseurs et applique isVaultScoped Fail-Closed', () => {
  const addr = '12 rue de la Paix, 75002 Paris';
  const encoded = encodeURIComponent(addr);

  assert.equal(
    buildMapUri(addr, 'openstreetmap'),
    `https://www.openstreetmap.org/search?query=${encoded}`
  );
  assert.equal(
    buildMapUri(addr, 'google'),
    `https://www.google.com/maps/search/?api=1&query=${encoded}`
  );
  assert.equal(
    buildMapUri(addr, 'apple'),
    `https://maps.apple.com/?q=${encoded}`
  );

  assert.equal(buildMapUri('   ', 'openstreetmap'), null);
  assert.equal(buildMapUri(addr, 'openstreetmap', { isVaultScoped: true }), null);
  assert.equal(buildMapUri(addr, 'google', { isVaultScoped: true }), null);
  assert.equal(buildMapUri(addr, 'apple', { isVaultScoped: true }), null);
});

test('Détecteur 6 langues — URL, e-mail, téléphones E.164 et nationaux (fr/en/nl/de/es/it)', () => {
  const sample = [
    'Site https://cami.example.org/guide. et www.example.com!',
    'Contact : Support@Example.ORG',
    'FR +33 1 42 68 53 00 | 06 12 34 56 78 | 01.42.68.53.00',
    'EN (415) 555-0199 | 020 7946 0958 | +44 20 7946 0958',
    'NL 06 12345678 | 020 123 4567 | +31 20 123 4567',
    'DE 030 1234567 | +49 30 1234567',
    'ES 612 345 678 | 91 234 56 78 | +34 912 345 678',
    'IT 347 123 4567 | +39 06 12345678',
  ].join('\n');

  const entities = detectInteractiveEntities(sample);
  const urls = entities.filter((e) => e.kind === 'url').map((e) => e.normalized);
  const emails = entities.filter((e) => e.kind === 'email').map((e) => e.normalized);
  const phones = entities.filter((e) => e.kind === 'phone').map((e) => e.normalized);

  assert.ok(urls.includes('https://cami.example.org/guide'), `URL attendue absente : ${urls}`);
  assert.ok(urls.includes('https://www.example.com/'), `URL www attendue absente : ${urls}`);
  assert.deepEqual(emails, ['support@example.org']);

  const expectedPhones = [
    '+33142685300',
    '0612345678',
    '0142685300',
    '4155550199',
    '02079460958',
    '+442079460958',
    '0612345678',
    '0201234567',
    '+31201234567',
    '0301234567',
    '+49301234567',
    '612345678',
    '912345678',
    '+34912345678',
    '3471234567',
    '+390612345678',
  ];
  for (const expected of expectedPhones) {
    assert.ok(phones.includes(expected), `Téléphone attendu absent (${expected}) dans : ${phones.join(', ')}`);
  }
});

test('Détecteur 6 langues — adresses postales fr/en/nl/de/es/it avec fournisseur de carte', () => {
  const cases: readonly { readonly locale: string; readonly input: string; readonly expectedPart: string }[] = [
    { locale: 'fr', input: 'Bureau : 12 rue de la Paix, 75002 Paris', expectedPart: '12 rue de la Paix, 75002 Paris' },
    { locale: 'en', input: 'Office: 221B Baker Street, London NW1 6XE', expectedPart: '221B Baker Street, London NW1 6XE' },
    { locale: 'en', input: 'HQ: 1600 Amphitheatre Parkway, Mountain View, CA 94043', expectedPart: '1600 Amphitheatre Parkway, Mountain View, CA 94043' },
    { locale: 'nl', input: 'Adres: Kalverstraat 92, 1012 PH Amsterdam', expectedPart: 'Kalverstraat 92, 1012 PH Amsterdam' },
    { locale: 'de', input: 'Adresse: Friedrichstraße 43, 10117 Berlin', expectedPart: 'Friedrichstraße 43, 10117 Berlin' },
    { locale: 'es', input: 'Dirección: Calle Mayor 15, 28013 Madrid', expectedPart: 'Calle Mayor 15, 28013 Madrid' },
    { locale: 'it', input: 'Indirizzo: Via Roma 12, 00184 Roma', expectedPart: 'Via Roma 12, 00184 Roma' },
  ];

  for (const tc of cases) {
    const detected = detectInteractiveEntities(tc.input, { mapProvider: 'apple' });
    const addresses = detected.filter((e) => e.kind === 'address');
    assert.equal(addresses.length, 1, `Adresse attendue pour [${tc.locale}] : ${tc.input} (trouvé : ${JSON.stringify(addresses)})`);
    assert.equal(addresses[0].normalized, tc.expectedPart);
    assert.ok(addresses[0].actionUri.startsWith('https://maps.apple.com/?q='));
  }
});

test('Anti-faux-positifs — rejette montants, %, dates, IBAN, SIRET et TVA', () => {
  const noise = [
    'Facture : 1 250 € TTC',
    'Montants : 12 345 678 €, € 99.50, $1,250.00, £450, CHF 1 200.50, 12 345 678 EUR',
    'Remise : 45 % ou 12.5% ou 12345678%',
    'Dates : 12/05/2026, 2026-05-12, 12.05.2026, 14:30, 14h30',
    'IBAN : FR76 3000 6000 0112 3456 7890 189',
    'DE89 3704 0044 0532 0130 00',
    'SIRET 732 829 320 00074',
    '732 829 320 00074 et 73282932000074',
    'TVA FR40123456789 et BTW NL123456789B01 et FR 40 123 456 789',
  ].join('\n');

  const entities = detectInteractiveEntities(noise);
  assert.deepEqual(entities, [], `Faux positifs détectés : ${JSON.stringify(entities)}`);
});

test('Garde Fail-Closed & bornage anti-ReDoS (<= 8 000 car.)', () => {
  const sensitive = 'Appel 06 12 34 56 78 — https://secret.example.org — secret@example.org';
  assert.deepEqual(detectInteractiveEntities(sensitive, { isVaultScoped: true }), []);
  assert.deepEqual(detectInteractiveEntities(sensitive, { enabled: false }), []);

  // Vérifie le tronquage strict à MAX_ENTITY_SCAN_LENGTH
  const padding = 'a'.repeat(MAX_ENTITY_SCAN_LENGTH + 50);
  const afterCap = `${padding} 06 12 34 56 78 https://beyond.example.org`;
  assert.deepEqual(detectInteractiveEntities(afterCap), []);

  // Stress anti-ReDoS linéaire
  const stressInput = `${'012345 '.repeat(1200)} 06 98 76 54 32`;
  const startedAt = Date.now();
  const result = detectInteractiveEntities(stressInput);
  assert.ok(Date.now() - startedAt < 500, 'Exécution anormalement lente (risque ReDoS)');
  assert.ok(Array.isArray(result));
});

test('vCard 3.0 — échappement, fins CRLF, filtrage URL et pliage <= 75 octets UTF-8', () => {
  assert.equal(escapeVCardValue('A\\B;C,D\nE\r\nF'), 'A\\\\B\\;C\\,D\\nE\\nF');

  const multiByteNote = 'Échéance très longue avec €uros, Straße, España, 日本語 et 😀😀😀😀😀 pour tester le pliage UTF-8 strict !';
  const folded = foldVCardLine(`NOTE:${multiByteNote}`, VCARD_MAX_LINE_OCTETS);
  const foldedLines = folded.split(VCARD_CRLF);
  assert.ok(foldedLines.length > 1);
  for (const line of foldedLines) {
    assert.ok(
      ENCODER.encode(line).byteLength <= VCARD_MAX_LINE_OCTETS,
      `Ligne > 75 octets UTF-8 : ${ENCODER.encode(line).byteLength} o (${line})`
    );
  }
  const unfolded = foldedLines.map((l, idx) => (idx === 0 ? l : l.slice(1))).join('');
  assert.equal(unfolded, `NOTE:${multiByteNote}`);
  assert.ok(!unfolded.includes('\uFFFD'), 'Caractère multi-octets corrompu lors du pliage');

  const badUrl = `${['java', 'script:'].join('')}alert(1)`;
  const vcard = buildVCard30({
    fullName: 'Élodie D’Alméda',
    organization: 'Atelier; Nord, Sud',
    title: 'Directrice',
    phones: ['+33 6 12 34 56 78'],
    emails: ['elodie@example.org'],
    urls: ['https://atelier.example.org', badUrl, 'data:text/plain,x'],
    addresses: ['12 rue de la Paix, 75002 Paris'],
    note: `Ligne 1\nLigne 2, point-virgule ; backslash \\ — ${multiByteNote}`,
    uid: '01950000-0000-7000-8000-000000000042',
  });

  assert.ok(vcard.startsWith(`BEGIN:VCARD${VCARD_CRLF}VERSION:3.0${VCARD_CRLF}`));
  assert.ok(vcard.endsWith(`END:VCARD${VCARD_CRLF}`));
  assert.ok(!vcard.includes('alert(1)'));
  assert.ok(!vcard.includes('data:text/plain'));
  assert.ok(vcard.includes('URL:https://atelier.example.org'));
  assert.ok(vcard.includes('ORG:Atelier\\; Nord\\, Sud'));

  const allLines = vcard.split(VCARD_CRLF).filter((l) => l.length > 0);
  for (const line of allLines) {
    assert.ok(
      ENCODER.encode(line).byteLength <= VCARD_MAX_LINE_OCTETS,
      `Ligne vCard > ${VCARD_MAX_LINE_OCTETS} octets : ${line}`
    );
  }
});
