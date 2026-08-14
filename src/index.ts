export * from "./config.js";
export * from "./domain.js";
export * from "./validation.js";
export * from "./runtime.js";
export * from "./factories.js";
export * from "./decision-color.js";
export * from "./decision-color-share.js";
export * from "./decision-snapshot.js";
export * from "./decision-review.js";
export * from "./practice-content.js";
export * from "./practice.js";
export * from "./company-mission.js";
export * from "./risk-radar.js";
export * from "./migration.js";
export * from "./onboarding.js";
export * from "./export-import.js";
export * from "./storage/repositories.js";

import { APP_VERSION, SCHEMA_VERSION } from "./config.js";
import { createDefaultAppSettings } from "./factories.js";
import type { AppSettings } from "./domain.js";
import { DataTransferService } from "./export-import.js";
import { LegacyMigrationService, type KeyValueStorage, type MigrationHooks } from "./migration.js";
import { BrowserIdGenerator, Sha256Hasher, SystemClock, type Clock, type Hasher, type IdGenerator } from "./runtime.js";
import { IndexedDbDatabase } from "./storage/indexed-db.js";
import { DataRepositories } from "./storage/repositories.js";

export interface DataLayerOptions {
  indexedDB?: IDBFactory;
  legacyStorage: KeyValueStorage;
  databaseName?: string;
  idGenerator?: IdGenerator;
  clock?: Clock;
  hasher?: Hasher;
  migrationHooks?: MigrationHooks;
}

export interface DataLayer {
  schemaVersion: typeof SCHEMA_VERSION;
  appVersion: string;
  repositories: DataRepositories;
  migration: LegacyMigrationService;
  transfer: DataTransferService;
  deleteAllLocalData(): Promise<AppSettings>;
  close(): void;
}

export async function initializeDataLayer(options: DataLayerOptions): Promise<DataLayer> {
  const idGenerator = options.idGenerator ?? new BrowserIdGenerator();
  const clock = options.clock ?? new SystemClock();
  const hasher = options.hasher ?? new Sha256Hasher();
  const database = await IndexedDbDatabase.open(options.indexedDB ?? globalThis.indexedDB, options.databaseName);
  const repositories = new DataRepositories(database, hasher);
  const storedSettings = await repositories.appSettings.list();
  if (storedSettings.length === 0) {
    await repositories.appSettings.create(createDefaultAppSettings(idGenerator, clock));
  } else if (storedSettings.length !== 1) {
    throw new Error(`APP_SETTINGS_COUNT_INVALID:${storedSettings.length}`);
  }
  const migrationDependencies = { storage: options.legacyStorage, database, repositories, idGenerator, clock, hasher };
  const migration = new LegacyMigrationService(options.migrationHooks
    ? { ...migrationDependencies, hooks: options.migrationHooks }
    : migrationDependencies);
  const transfer = new DataTransferService(database, clock, hasher);
  const deleteAllLocalData = async (): Promise<AppSettings> => {
    await database.clearAll();
    const settings = createDefaultAppSettings(idGenerator, clock);
    await repositories.appSettings.create(settings);
    const verifiedSettings = await repositories.appSettings.list();
    if (verifiedSettings.length !== 1 || verifiedSettings[0]?.id !== settings.id) throw new Error("LOCAL_DATA_RESET_VERIFICATION_FAILED");
    return settings;
  };
  return { schemaVersion: SCHEMA_VERSION, appVersion: APP_VERSION, repositories, migration, transfer, deleteAllLocalData, close: () => database.close() };
}
