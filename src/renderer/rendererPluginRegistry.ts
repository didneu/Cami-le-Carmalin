/**
 * @file src/renderer/rendererPluginRegistry.ts
 * @description Registre feuille des chargeurs paresseux `ViewPlugin` et `BriquePlugin`
 *   (extrait de `carnetViewHost.ts` pour éliminer tout cycle avec `shellModalsBridgeHelpers.ts`).
 */

import type { BriquePlugin, ViewPlugin } from '../contracts/plugins.ts';
import { parseBriqueModuleKey } from '../compute/moduleKeyUtils.ts';
import { normalizeViewId } from './rendererHelpers.ts';

export type ViewPluginLoader = () => Promise<ViewPlugin<HTMLElement>>;
export type BriquePluginLoader = () => Promise<BriquePlugin<HTMLElement>>;

const globalViewLoaders = new Map<string, ViewPluginLoader>();
const globalBriqueLoaders = new Map<string, BriquePluginLoader>();

export function registerViewPlugin(viewId: string, loader: ViewPluginLoader): void {
  if (viewId.trim().length > 0) globalViewLoaders.set(normalizeViewId(viewId), loader);
}

export function clearRegisteredViewPlugins(): void {
  globalViewLoaders.clear();
}

export function registerBriquePlugin(briqueId: string, loader: BriquePluginLoader): void {
  const parsed = parseBriqueModuleKey(briqueId.trim());
  if (parsed.isValid) globalBriqueLoaders.set(parsed.briqueId, loader);
}

export function clearRegisteredBriquePlugins(): void {
  globalBriqueLoaders.clear();
}

export function getRegisteredViewPluginLoader(viewId: string): ViewPluginLoader | undefined {
  return globalViewLoaders.get(normalizeViewId(viewId));
}

export function getRegisteredBriquePluginLoader(briqueId: string): BriquePluginLoader | undefined {
  const parsed = parseBriqueModuleKey(briqueId.trim());
  return parsed.isValid ? globalBriqueLoaders.get(parsed.briqueId) : undefined;
}

export function listRegisteredViewIds(): string[] {
  return Array.from(globalViewLoaders.keys()).sort();
}

export function listRegisteredBriqueIds(): string[] {
  return Array.from(globalBriqueLoaders.keys()).sort();
}
