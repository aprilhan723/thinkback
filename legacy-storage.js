(function createLegacyStorageRepository(globalObject) {
  'use strict';

  const key = 'thinkback-data-v1';
  const defaults = { dailyCompleted: false, passports: [], receipts: [] };

  function isObject(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }

  function storageError(code) {
    const error = new Error(code);
    error.code = code;
    return error;
  }

  function parse(raw) {
    if (raw === null) return { ...defaults, passports: [], receipts: [] };
    let parsed;
    try { parsed = JSON.parse(raw); }
    catch { throw storageError('LEGACY_INVALID_JSON'); }
    if (
      !isObject(parsed)
      || (parsed.dailyCompleted !== undefined && typeof parsed.dailyCompleted !== 'boolean')
      || (parsed.passports !== undefined && !Array.isArray(parsed.passports))
      || (parsed.receipts !== undefined && !Array.isArray(parsed.receipts))
    ) {
      throw storageError('LEGACY_UNSUPPORTED_SHAPE');
    }
    return { ...defaults, ...parsed };
  }

  function load() {
    return parse(globalObject.localStorage.getItem(key));
  }

  function save(value, expectedRaw) {
    if (!isObject(value) || !Array.isArray(value.passports) || !Array.isArray(value.receipts) || typeof value.dailyCompleted !== 'boolean') {
      throw storageError('LEGACY_INVALID_WRITE');
    }
    const currentRaw = globalObject.localStorage.getItem(key);
    if (arguments.length >= 2 && currentRaw !== expectedRaw) throw storageError('LEGACY_CONFLICT');
    const rawValue = JSON.stringify(value);
    globalObject.localStorage.setItem(key, rawValue);
    return rawValue;
  }

  function clear(expectedRaw) {
    const currentRaw = globalObject.localStorage.getItem(key);
    if (arguments.length >= 1 && currentRaw !== expectedRaw) throw storageError('LEGACY_CONFLICT');
    globalObject.localStorage.removeItem(key);
  }

  function readRawSafely() {
    try { return { ok: true, value: globalObject.localStorage.getItem(key) }; }
    catch { return { ok: false, value: null }; }
  }

  function loadSafely() {
    const read = readRawSafely();
    if (!read.ok) return { ok: false, value: null, rawValue: null, code: 'LEGACY_READ_FAILED' };
    try { return { ok: true, value: parse(read.value), rawValue: read.value }; }
    catch (error) { return { ok: false, value: null, rawValue: read.value, code: error?.code ?? 'LEGACY_READ_FAILED' }; }
  }

  function saveSafely(value, expectedRaw) {
    try {
      const rawValue = arguments.length >= 2 ? save(value, expectedRaw) : save(value);
      return { ok: true, rawValue };
    } catch (error) {
      return { ok: false, code: error?.code ?? 'LEGACY_WRITE_FAILED', rawValue: readRawSafely().value };
    }
  }

  function clearSafely(expectedRaw) {
    try {
      if (arguments.length >= 1) clear(expectedRaw);
      else clear();
      return { ok: true, rawValue: null };
    } catch (error) {
      return { ok: false, code: error?.code ?? 'LEGACY_DELETE_FAILED', rawValue: readRawSafely().value };
    }
  }

  globalObject.ThinkBackLegacyStorage = Object.freeze({ key, load, save, clear, readRawSafely, loadSafely, saveSafely, clearSafely });
})(window);
