import { describe, expect, it } from 'vitest';
import { parseEnv } from '../src/env';

describe('env', () => {
  it('uses dev defaults and fixed dev secrets for a local APP_URL', () => {
    const e = parseEnv({});
    expect(e.APP_URL).toBe('http://localhost:8080');
    expect(e.isLocal).toBe(true);
    expect(e.SESSION_SECRET).toMatch(/insecure-dev/);
    expect(e.DAILY_RESET_TZ).toBe('America/New_York');
    expect(e.GUEST_ROLL_CLAIMING_ENABLED).toBe(false);
  });

  it('requires real secrets for a public APP_URL', () => {
    expect(() => parseEnv({ APP_URL: 'https://mitdle.example.com' })).toThrow(/SESSION_SECRET/);
    const s = 'x'.repeat(32);
    const e = parseEnv({
      APP_URL: 'https://mitdle.example.com',
      SESSION_SECRET: s,
      EMAIL_HASH_SECRET: s,
      IP_HASH_SECRET: s,
      ROLL_CLAIM_SECRET: s,
      GUEST_ROLL_CLAIMING_ENABLED: 'true',
    });
    expect(e.isLocal).toBe(false);
    expect(e.appOrigin).toBe('https://mitdle.example.com');
    expect(e.GUEST_ROLL_CLAIMING_ENABLED).toBe(true);
  });

  it('treats an empty PROXY_SECRET as unset and rejects a short one', () => {
    expect(parseEnv({ PROXY_SECRET: '' }).PROXY_SECRET).toBeUndefined();
    expect(parseEnv({ PROXY_SECRET: 'p'.repeat(32) }).PROXY_SECRET).toBe('p'.repeat(32));
    expect(() => parseEnv({ PROXY_SECRET: 'short' })).toThrow(/PROXY_SECRET/);
  });

  it('rejects an unknown time zone', () => {
    expect(() => parseEnv({ DAILY_RESET_TZ: 'Mars/Olympus' })).toThrow(/time zone/);
  });
});
