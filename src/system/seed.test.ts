import { describe, expect, it } from 'vitest';
import { createRng } from './seed';

describe('seed', () => {
  it('is deterministic per id', () => {
    const a = createRng('day-1'), b = createRng('day-1'), c = createRng('day-2');
    const xa = [a(), a(), a()], xb = [b(), b(), b()];
    expect(xa).toEqual(xb);
    expect(c()).not.toBe(xa[0]);
    xa.forEach((x) => expect(x >= 0 && x < 1).toBe(true));
  });
});
