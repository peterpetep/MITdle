import { describe, it, expect } from 'vitest';
import { dayKey, msUntilNextDay } from '../src/game/day';

const H = 3_600_000;

describe('dayKey (America/New_York)', () => {
  it('switches exactly at NY midnight (EST, UTC-5)', () => {
    expect(dayKey(new Date('2027-01-15T04:59:59.999Z'))).toBe('2027-01-14');
    expect(dayKey(new Date('2027-01-15T05:00:00.000Z'))).toBe('2027-01-15');
  });
  it('switches exactly at NY midnight (EDT, UTC-4)', () => {
    expect(dayKey(new Date('2027-07-04T03:59:59.999Z'))).toBe('2027-07-03');
    expect(dayKey(new Date('2027-07-04T04:00:00.000Z'))).toBe('2027-07-04');
  });
  it('spring-forward day 2027-03-14', () => {
    expect(dayKey(new Date('2027-03-14T04:59:59.999Z'))).toBe('2027-03-13');
    expect(dayKey(new Date('2027-03-14T05:00:00.000Z'))).toBe('2027-03-14');
    // next midnight is in EDT
    expect(dayKey(new Date('2027-03-15T03:59:59.999Z'))).toBe('2027-03-14');
    expect(dayKey(new Date('2027-03-15T04:00:00.000Z'))).toBe('2027-03-15');
  });
  it('fall-back day 2027-11-07', () => {
    expect(dayKey(new Date('2027-11-07T03:59:59.999Z'))).toBe('2027-11-06');
    expect(dayKey(new Date('2027-11-07T04:00:00.000Z'))).toBe('2027-11-07');
    expect(dayKey(new Date('2027-11-08T04:59:59.999Z'))).toBe('2027-11-07');
    expect(dayKey(new Date('2027-11-08T05:00:00.000Z'))).toBe('2027-11-08');
  });
});

describe('msUntilNextDay', () => {
  it('normal day: 24h from midnight', () => {
    expect(msUntilNextDay(new Date('2027-01-15T05:00:00Z'))).toBe(24 * H);
    expect(msUntilNextDay(new Date('2027-01-15T04:59:59Z'))).toBe(1000);
  });
  it('23h on spring-forward day', () => {
    expect(msUntilNextDay(new Date('2027-03-14T05:00:00Z'))).toBe(23 * H);
    // 1:30 EST → midnight EDT is 21.5h later
    expect(msUntilNextDay(new Date('2027-03-14T06:30:00Z'))).toBe(21.5 * H);
    // after the jump: 3:00 EDT = 07:00Z
    expect(msUntilNextDay(new Date('2027-03-14T07:00:00Z'))).toBe(21 * H);
  });
  it('25h on fall-back day', () => {
    expect(msUntilNextDay(new Date('2027-11-07T04:00:00Z'))).toBe(25 * H);
    // 1:30 EDT (first) and 1:30 EST (second)
    expect(msUntilNextDay(new Date('2027-11-07T05:30:00Z'))).toBe(23.5 * H);
    expect(msUntilNextDay(new Date('2027-11-07T06:30:00Z'))).toBe(22.5 * H);
  });
  it('day before spring-forward ends at EST midnight', () => {
    expect(msUntilNextDay(new Date('2027-03-13T12:00:00Z'))).toBe(17 * H);
  });
});
