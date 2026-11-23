export function next(seed: number): { value: number; seed: number } {
  const nextSeed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(nextSeed ^ (nextSeed >>> 15), nextSeed | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, seed: nextSeed };
}

export function shuffle<T>(items: readonly T[], seed: number): { arr: T[]; seed: number } {
  const arr = [...items];
  let currentSeed = seed | 0;
  for (let i = arr.length - 1; i > 0; i--) {
    const r = next(currentSeed);
    currentSeed = r.seed;
    const j = Math.floor(r.value * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return { arr, seed: currentSeed };
}
