import { config } from '../config';

// Неудачные попытки входа в памяти процесса: N неудач за окно — пауза до конца окна.
export class FailureLimiter {
  private failures = new Map<string, number[]>();

  constructor(
    private maxFailures: number,
    private windowMs: number,
    private now: () => number = Date.now,
  ) {}

  private recent(key: string): number[] {
    const since = this.now() - this.windowMs;
    const list = (this.failures.get(key) ?? []).filter((t) => t > since);
    if (list.length) this.failures.set(key, list);
    else this.failures.delete(key);
    return list;
  }

  // Сколько миллисекунд осталось до разблокировки; 0 — можно пробовать.
  retryAfterMs(key: string): number {
    const list = this.recent(key);
    if (list.length < this.maxFailures) return 0;
    return list[list.length - this.maxFailures]! + this.windowMs - this.now();
  }

  fail(key: string) {
    this.failures.set(key, [...this.recent(key), this.now()]);
  }

  reset(key: string) {
    this.failures.delete(key);
  }

  clear() {
    this.failures.clear();
  }
}

export const loginLimiter = new FailureLimiter(config.loginLimit.maxFailures, config.loginLimit.windowMs);
