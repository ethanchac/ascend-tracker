interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

export class SessionCache<T> {
  private prefix: string;
  private ttl: number;

  constructor(prefix: string, ttlMs: number) {
    this.prefix = prefix;
    this.ttl = ttlMs;
  }

  set(key: string, value: T): void {
    const entry: CacheEntry<T> = {
      value,
      expiresAt: Date.now() + this.ttl,
    };
    try {
      sessionStorage.setItem(
        `${this.prefix}:${key}`,
        JSON.stringify(entry)
      );
    } catch (e) {
      console.warn("Failed to write to sessionStorage:", e);
    }
  }

  get(key: string): T | null {
    try {
      const item = sessionStorage.getItem(`${this.prefix}:${key}`);
      if (!item) return null;

      const entry: CacheEntry<T> = JSON.parse(item);

      if (Date.now() > entry.expiresAt) {
        sessionStorage.removeItem(`${this.prefix}:${key}`);
        return null;
      }

      return entry.value;
    } catch (e) {
      console.warn("Failed to read from sessionStorage:", e);
      return null;
    }
  }

  has(key: string): boolean {
    return this.get(key) !== null;
  }

  clear(): void {
    try {
      const keys = Object.keys(sessionStorage);
      for (const key of keys) {
        if (key.startsWith(`${this.prefix}:`)) {
          sessionStorage.removeItem(key);
        }
      }
    } catch (e) {
      console.warn("Failed to clear sessionStorage:", e);
    }
  }
}
