import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const source = await readFile(new URL('../legacy-storage.js', import.meta.url), 'utf8');

function createRepository(initialValues = {}, failures = {}) {
  const values = new Map(Object.entries(initialValues));
  const localStorage = {
    getItem(key) { if (failures.get) throw new Error('read blocked'); return values.get(key) ?? null; },
    setItem(key, value) { if (failures.set) throw new Error('quota exceeded'); values.set(key, String(value)); },
    removeItem(key) { if (failures.remove) throw new Error('delete blocked'); values.delete(key); },
  };
  const window = { localStorage };
  vm.runInNewContext(source, { window });
  return { repository: window.ThinkBackLegacyStorage, values };
}

test('legacy repository reads valid v1 records and preserves unknown fields on save', () => {
  const original = {
    dailyCompleted: true,
    passports: [{ company: 'Existing Co', unknownPassportField: 42 }],
    receipts: [{ company: 'Existing Co', unknownReceiptField: 'retain' }],
    unknownRootField: { retain: true },
  };
  const { repository, values } = createRepository({ 'thinkback-data-v1': JSON.stringify(original) });
  const loaded = repository.load();
  assert.equal(loaded.passports[0].unknownPassportField, 42);
  assert.equal(loaded.receipts[0].unknownReceiptField, 'retain');
  assert.equal(loaded.unknownRootField.retain, true);
  repository.save(loaded);
  assert.deepEqual(JSON.parse(values.get('thinkback-data-v1')), original);
});

test('legacy repository refuses to overwrite malformed source data', () => {
  const raw = '{malformed-json';
  const { repository, values } = createRepository({ 'thinkback-data-v1': raw });
  assert.throws(() => repository.load(), /LEGACY_INVALID_JSON/);
  assert.equal(values.get('thinkback-data-v1'), raw);
});

test('safe legacy operations report malformed, unavailable, and quota-failed storage without mutation', () => {
  const raw = '{malformed-json';
  const malformed = createRepository({ 'thinkback-data-v1': raw });
  const loadResult = malformed.repository.loadSafely();
  assert.equal(loadResult.ok, false);
  assert.equal(loadResult.rawValue, raw);
  assert.equal(malformed.values.get('thinkback-data-v1'), raw);

  const unavailable = createRepository({}, { get: true });
  assert.deepEqual({ ...unavailable.repository.loadSafely() }, { ok: false, value: null, rawValue: null, code: 'LEGACY_READ_FAILED' });

  const quota = createRepository({ 'thinkback-data-v1': JSON.stringify({ dailyCompleted: false, passports: [], receipts: [] }) }, { set: true });
  const before = quota.values.get('thinkback-data-v1');
  assert.equal(quota.repository.saveSafely({ dailyCompleted: true, passports: [], receipts: [] }).ok, false);
  assert.equal(quota.values.get('thinkback-data-v1'), before);
});

test('legacy repository rejects a non-Boolean daily completion without overwriting the raw value', () => {
  const raw = JSON.stringify({ dailyCompleted: 'yes', passports: [], receipts: [] });
  const { repository, values } = createRepository({ 'thinkback-data-v1': raw });
  const result = repository.loadSafely();
  assert.equal(result.ok, false);
  assert.equal(result.code, 'LEGACY_UNSUPPORTED_SHAPE');
  assert.equal(result.rawValue, raw);
  assert.equal(values.get('thinkback-data-v1'), raw);
});

test('stale writers and stale deletion confirmations cannot overwrite a newer tab', () => {
  const { repository, values } = createRepository();
  const firstLoad = repository.loadSafely();
  const secondLoad = repository.loadSafely();
  assert.equal(firstLoad.rawValue, null);
  assert.equal(secondLoad.rawValue, null);

  const firstSave = repository.saveSafely({ dailyCompleted: false, passports: [{ id: 'from-first-tab' }], receipts: [] }, firstLoad.rawValue);
  assert.equal(firstSave.ok, true);
  const secondSave = repository.saveSafely({ dailyCompleted: false, passports: [], receipts: [{ id: 'from-second-tab' }] }, secondLoad.rawValue);
  assert.equal(secondSave.ok, false);
  assert.equal(secondSave.code, 'LEGACY_CONFLICT');
  assert.deepEqual(JSON.parse(values.get('thinkback-data-v1')).passports, [{ id: 'from-first-tab' }]);

  const staleClear = repository.clearSafely(secondLoad.rawValue);
  assert.equal(staleClear.ok, false);
  assert.equal(staleClear.code, 'LEGACY_CONFLICT');
  assert.notEqual(values.get('thinkback-data-v1'), undefined);
});
