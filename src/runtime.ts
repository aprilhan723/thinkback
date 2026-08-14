import type { EntityId, JsonValue, UtcTimestamp } from "./domain.js";

export interface Clock {
  now(): UtcTimestamp;
}

export interface IdGenerator {
  next(): EntityId;
}

export interface Hasher {
  hash(value: JsonValue): Promise<string>;
}

export class SystemClock implements Clock {
  now(): UtcTimestamp {
    return new Date().toISOString();
  }
}

export class BrowserIdGenerator implements IdGenerator {
  constructor(private readonly cryptoProvider: Crypto = globalThis.crypto) {}

  next(): EntityId {
    if (typeof this.cryptoProvider?.randomUUID === "function") return this.cryptoProvider.randomUUID();
    if (typeof this.cryptoProvider?.getRandomValues !== "function") throw new Error("A secure browser-native ID generator is unavailable");
    const bytes = new Uint8Array(16);
    this.cryptoProvider.getRandomValues(bytes);
    bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
    bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
    const hex = [...bytes].map((entry) => entry.toString(16).padStart(2, "0"));
    return `${hex.slice(0, 4).join("")}-${hex.slice(4, 6).join("")}-${hex.slice(6, 8).join("")}-${hex.slice(8, 10).join("")}-${hex.slice(10).join("")}`;
  }
}

export class Sha256Hasher implements Hasher {
  constructor(private readonly cryptoProvider: Crypto = globalThis.crypto) {}

  async hash(value: JsonValue): Promise<string> {
    if (!this.cryptoProvider?.subtle) throw new Error("Web Crypto SHA-256 is unavailable");
    const encoded = new TextEncoder().encode(stableStringify(value));
    const digest = await this.cryptoProvider.subtle.digest("SHA-256", encoded);
    return [...new Uint8Array(digest)].map((entry) => entry.toString(16).padStart(2, "0")).join("");
  }
}

export function stableStringify(value: JsonValue): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((entry) => stableStringify(entry)).join(",")}]`;
  const entries = Object.entries(value).sort(([left], [right]) => left.localeCompare(right));
  return `{${entries.map(([key, entry]) => `${JSON.stringify(key)}:${stableStringify(entry)}`).join(",")}}`;
}

export function deepFreeze<T>(value: T, seen = new Set<object>()): Readonly<T> {
  if (typeof value !== "object" || value === null || seen.has(value)) return value;
  seen.add(value);
  for (const child of Object.values(value as Record<string, unknown>)) deepFreeze(child, seen);
  return Object.freeze(value);
}

export function cloneJson<T>(value: T): T {
  if (typeof structuredClone === "function") return structuredClone(value);
  return JSON.parse(JSON.stringify(value)) as T;
}
