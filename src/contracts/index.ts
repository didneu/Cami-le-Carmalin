/**
 * @file src/contracts/index.ts
 * @description Barrel unique du compartiment src/contracts/ (0 octet runtime).
 *   Exporte exclusivement des types et interfaces via `export type *`.
 *   Interdiction absolue de tout code exécutable, enum ou constante (ARCHITECTURE_TECHNIQUE §12.2).
 */

export type * from './core.ts';
export type * from './store.ts';
export type * from './extensibility.ts';
export type * from './entitlements.ts';
export type * from './plugins.ts';
export type * from './commands.ts';
export type * from './workerQueries.ts';
export type * from './computeWorkers.ts';
export type * from './workers.ts';
export type * from './aiPilot.ts';
export type * from './shareAndEntities.ts';
