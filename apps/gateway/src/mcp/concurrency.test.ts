import { describe, expect, it } from 'vitest';
import { Semaphore } from './concurrency.js';

describe('Semaphore', () => {
  it('limits concurrent holders', async () => {
    const semaphore = new Semaphore(2);
    const release1 = await semaphore.acquire();
    const release2 = await semaphore.acquire();
    expect(semaphore.inFlight).toBe(2);

    let thirdAcquired = false;
    const thirdPromise = semaphore.acquire().then((release) => {
      thirdAcquired = true;
      return release;
    });

    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(thirdAcquired).toBe(false);

    release1();
    const release3 = await thirdPromise;
    expect(thirdAcquired).toBe(true);
    release2();
    release3();
    expect(semaphore.inFlight).toBe(0);
  });
});
