export class LoginThrottle {
  private readonly failures = new Map<string, { count: number; blockedUntil: number }>();

  constructor(
    private readonly maxFailures = 5,
    private readonly windowMs = 60_000,
  ) {}

  assertAllowed(key: string): void {
    const entry = this.failures.get(key);
    if (entry && entry.blockedUntil > Date.now()) {
      throw new Error('Too many login attempts. Try again later.');
    }
  }

  recordFailure(key: string): void {
    const now = Date.now();
    const entry = this.failures.get(key);
    if (!entry || entry.blockedUntil < now) {
      this.failures.set(key, { count: 1, blockedUntil: 0 });
      return;
    }
    entry.count += 1;
    if (entry.count >= this.maxFailures) {
      entry.blockedUntil = now + this.windowMs;
      entry.count = 0;
    }
  }

  recordSuccess(key: string): void {
    this.failures.delete(key);
  }
}
