/**
 * @file src/appEntry.ts
 * @description Point d'entrée de démarrage de Cami le Carmalin (v2.0.0.0).
 * Coquille minimale en TypeScript pur et DOM natif (0 framework UI, CSS natif).
 */

export const APP_VERSION = '2.0.0.0';
export const APP_NAME = 'Cami le Carmalin';

export function mountShell(): void {
  const root = document.getElementById('cami-root');
  if (!root) return;

  root.innerHTML = '';

  const card = document.createElement('main');
  card.className = 'cami-shell-card';

  const badge = document.createElement('div');
  badge.className = 'cami-shell-badge';
  badge.textContent = `Version ${APP_VERSION} · Socle v2`;

  const title = document.createElement('h1');
  title.className = 'cami-shell-title';
  title.textContent = APP_NAME;

  const subtitle = document.createElement('p');
  subtitle.className = 'cami-shell-subtitle';
  subtitle.textContent = `Socle en préparation (${APP_VERSION})`;

  const desc = document.createElement('p');
  desc.className = 'cami-shell-desc';
  desc.textContent =
    'Archivage de la v1.8.0.8 dans /reference_historique_v1/ effectué avec succès. Coquille neutre TypeScript pur + DOM natif prête pour la refonte déclarative.';

  card.appendChild(badge);
  card.appendChild(title);
  card.appendChild(subtitle);
  card.appendChild(desc);

  root.appendChild(card);
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountShell);
  } else {
    mountShell();
  }
}
