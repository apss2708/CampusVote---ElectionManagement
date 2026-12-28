import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

// Node's experimental built-in localStorage (no --localstorage-file)
// shadows jsdom's and reads as undefined; provide a faithful in-memory
// Storage implementation when the platform one is unavailable.
if (!globalThis.localStorage) {
  class MemoryStorage {
    #store = new Map();

    get length() {
      return this.#store.size;
    }

    key(index) {
      return [...this.#store.keys()][index] ?? null;
    }

    getItem(key) {
      const k = String(key);
      return this.#store.has(k) ? this.#store.get(k) : null;
    }

    setItem(key, value) {
      this.#store.set(String(key), String(value));
    }

    removeItem(key) {
      this.#store.delete(String(key));
    }

    clear() {
      this.#store.clear();
    }
  }

  Object.defineProperty(globalThis, 'localStorage', {
    value: new MemoryStorage(),
    configurable: true,
    writable: true,
  });
}

afterEach(() => {
  cleanup();
  globalThis.localStorage.clear();
  vi.restoreAllMocks();
});
