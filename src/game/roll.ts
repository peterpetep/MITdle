// Uniform random index with crypto + rejection sampling (§6.1).

export function pickIndex(n: number): number {
  if (!Number.isInteger(n) || n <= 0 || n > 0x100000000) throw new RangeError(`pickIndex: bad n ${n}`);
  const range = 0x100000000; // 2^32
  const limit = range - (range % n); // accept values < limit
  const buf = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(buf);
    if (buf[0] < limit) return buf[0] % n;
  }
}
