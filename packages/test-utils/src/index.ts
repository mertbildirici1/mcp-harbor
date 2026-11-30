export function assertNever(value: never): never {
  throw new Error(`Unexpected value: ${String(value)}`);
}

export async function waitFor(
  predicate: () => Promise<boolean> | boolean,
  options: { timeoutMs?: number; intervalMs?: number; label?: string } = {},
): Promise<void> {
  const timeoutMs = options.timeoutMs ?? 10_000;
  const intervalMs = options.intervalMs ?? 100;
  const label = options.label ?? 'condition';
  const start = Date.now();

  while (Date.now() - start < timeoutMs) {
    if (await predicate()) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }

  throw new Error(`Timed out waiting for ${label} after ${timeoutMs}ms`);
}

export function sampleLabeledDemoBatch(size = 5): Array<{ tool: string; args: unknown }> {
  return Array.from({ length: size }, (_, index) => ({
    tool: index % 2 === 0 ? 'echo_echo_text' : 'calculator_add',
    args:
      index % 2 === 0
        ? { text: `demo-call-${index + 1}` }
        : { a: index + 1, b: index + 2 },
  }));
}
