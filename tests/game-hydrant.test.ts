import { describe, it, expect } from 'vitest';
import { hydrantUrl, packOneClass, pickHydrantSubject } from '../src/game/hydrant';

const decode = (url: string) => {
  const s = new URL(url).searchParams.get('s')!;
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
};

describe('hydrant link', () => {
  it('packs [[[id]], null, 0, []] as MessagePack (matches msgpackr output)', () => {
    // msgpackr.pack([[["18.701"]], null, 0, []])
    expect([...packOneClass('18.701')]).toEqual([0x94, 0x91, 0x91, 0xa6, 0x31, 0x38, 0x2e, 0x37, 0x30, 0x31, 0xc0, 0x00, 0x90]);
  });

  it('builds the same URL Hydrant would', () => {
    expect(hydrantUrl('18.701')).toBe('https://hydrant.mit.edu/?s=lJGRpjE4LjcwMcAAkA%3D%3D');
  });

  it('round-trips letter departments', () => {
    const bytes = decode(hydrantUrl('21M.301'));
    expect(new TextDecoder().decode(bytes.slice(4, 4 + (bytes[3] & 0x1f)))).toBe('21M.301');
  });

  it('picks the canonical number, then an alias, then nothing', () => {
    const offered = new Set(['18.701', '11.C01', '6.3900']);
    expect(pickHydrantSubject('18.701', ['11.C01'], offered)).toBe('18.701');
    expect(pickHydrantSubject('6.036', ['6.3900'], offered)).toBe('6.3900');
    expect(pickHydrantSubject('21M.999', [], offered)).toBeNull();
    expect(pickHydrantSubject('6.3900-6.3909', [], offered)).toBe('6.3900');
  });
});
