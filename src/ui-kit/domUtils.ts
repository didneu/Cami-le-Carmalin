/**
 * @file src/ui-kit/domUtils.ts
 * @description Utilitaires DOM natifs minimalistes mutualisés dans `src/ui-kit/` (P2.2 & P1.7a).
 */

/** Résout le `Document` actif de façon défensive. */
export function resolveDoc(doc?: Document, context = 'ui-kit'): Document {
  const active = doc ?? (typeof document !== 'undefined' ? document : null);
  if (!active) throw new Error(`${context} requiert un Document actif.`);
  return active;
}

/** Crée un élément DOM natif avec classe et texte échappé (zéro `innerHTML`). */
export function mkEl(doc: Document, tag: string, className?: string, text?: string): HTMLElement {
  const el = doc.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

/** Parse et borne un entier saisi par l'utilisateur. */
export function clampInt(raw: string, min: number, max: number, fallback: number): number {
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

/**
 * Filtre défensif d'URL d'image (`Card.thumbnailSrc`) bloquant `javascript:` et `data:text/html`.
 * Autorise exclusivement `blob:`, `data:image/`, chemins relatifs `./` ou `/`, `https://` et `http://`.
 */
export function isSafeImageUrl(raw: string | null | undefined): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (trimmed.length === 0) return false;
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('javascript:') || lower.startsWith('vbscript:') || lower.startsWith('data:text/')) {
    return false;
  }
  return (
    lower.startsWith('blob:') ||
    lower.startsWith('data:image/') ||
    lower.startsWith('./') ||
    lower.startsWith('../') ||
    lower.startsWith('/') ||
    lower.startsWith('https://') ||
    lower.startsWith('http://')
  );
}
