/**
 * Deterministic seeded PRNG (Mulberry32).
 * Pure TypeScript — zero Math.random() or browser APIs.
 */

export function mulberry32Next(state: number): { value: number; nextState: number } {
  let t = (state + 0x6d2b79f5) | 0;
  const nextState = t;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, nextState };
}

export function createMulberry32(seed: number): () => number {
  let state = seed | 0;
  return () => {
    const res = mulberry32Next(state);
    state = res.nextState;
    return res.value;
  };
}
