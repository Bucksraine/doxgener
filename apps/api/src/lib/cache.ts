// Простой кэш в памяти процесса с временем жизни записи.
export class TtlCache<T> {
  private items = new Map<string, { value: T; expiresAt: number }>();

  constructor(
    private ttlMs: number,
    private now: () => number = Date.now,
  ) {}

  get(key: string): T | undefined {
    const item = this.items.get(key);
    if (!item) return undefined;
    if (item.expiresAt <= this.now()) {
      this.items.delete(key);
      return undefined;
    }
    return item.value;
  }

  set(key: string, value: T) {
    this.items.set(key, { value, expiresAt: this.now() + this.ttlMs });
  }

  clear() {
    this.items.clear();
  }
}
