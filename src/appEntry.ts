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

  const card = document.createElement('div');
  card.style.background = '#1e293b';
  card.style.border = '1px solid #334155';
  card.style.borderRadius = '1rem';
  card.style.padding = '2rem';
  card.style.textAlign = 'center';
  card.style.boxShadow = '0 10px 25px -5px rgba(0, 0, 0, 0.5)';

  const badge = document.createElement('div');
  badge.textContent = `Version ${APP_VERSION} · Phase 1B`;
  badge.style.display = 'inline-block';
  badge.style.background = '#0369a1';
  badge.style.color = '#e0f2fe';
  badge.style.fontSize = '0.85rem';
  badge.style.fontWeight = '600';
  badge.style.padding = '0.25rem 0.75rem';
  badge.style.borderRadius = '9999px';
  badge.style.marginBottom = '1.25rem';

  const title = document.createElement('h1');
  title.textContent = APP_NAME;
  title.style.fontSize = '1.75rem';
  title.style.fontWeight = '700';
  title.style.marginBottom = '0.5rem';
  title.style.color = '#f8fafc';

  const subtitle = document.createElement('p');
  subtitle.textContent = `Socle en préparation (${APP_VERSION})`;
  subtitle.style.fontSize = '1.1rem';
  subtitle.style.fontWeight = '500';
  subtitle.style.color = '#38bdf8';
  subtitle.style.marginBottom = '1.25rem';

  const desc = document.createElement('p');
  desc.textContent =
    'Archivage de la v1.8.0.8 dans /reference_historique_v1/ effectué avec succès. Coquille neutre TypeScript pur + DOM natif prête pour la refonte déclarative.';
  desc.style.fontSize = '0.95rem';
  desc.style.lineHeight = '1.6';
  desc.style.color = '#94a3b8';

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
