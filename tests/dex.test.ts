import { describe, expect, it } from 'vitest';
import {
  buildCourses,
  compareCourses,
  courseProgress,
  entriesFromHistory,
  numberIndex,
  resolveCollection,
  tierProgress,
  timesCollected,
  timesInHistory,
  maskNumber,
} from '../src/shared/dex';
import type { ClassRecord, Meta, Tier } from '../src/shared/types';

const cls = (id: string, ep: number, tr: Tier, al: string[] = []): ClassRecord => ({
  id, al, d: id.split('.')[0]!, t: `Title ${id}`, x: '', b: [], s: [], f: {}, ep, pc: 0, bp: 0, rk: 0, tr,
});

const classes = [
  cls('6.100A', 100, 'common'),
  cls('6.1220', 90000, 'mythic', ['18.410']),
  cls('6.3900', 5000, 'rare'),
  cls('18.01', 200, 'common'),
  cls('21M.301', 300, 'uncommon'),
  cls('CMS.100', 400, 'uncommon', ['21W.100']),
];
const meta: Meta = {
  generatedAt: 'x',
  N: classes.length,
  badges: [{ id: 'DEPT_6', label: 'Course 6', description: 'EECS', emoji: '💻', score: 1, p: 0.1, tier: 'common' } as Meta['badges'][number]],
  deptNames: { '6': 'Electrical Engineering and Computer Science', '18': 'Mathematics' },
};

describe('class dex helpers', () => {
  it('masks uncollected numbers to the course and first character', () => {
    expect(maskNumber('18.062')).toBe('18.0??');
    expect(maskNumber('6.100A')).toBe('6.1???');
    expect(maskNumber('21.UR')).toBe('21.U?');
    expect(maskNumber('21M.3')).toBe('21M.3?');
    expect(maskNumber('3.693-3.699')).toBe('3.6??');
  });

  it('orders numbered courses first, then letter codes', () => {
    expect(['CMS', '21M', '6', '18', '21', '2', 'WGS', '21A'].sort(compareCourses)).toEqual(['2', '6', '18', '21', '21A', '21M', 'CMS', 'WGS']);
  });

  it('groups by course, puts cross-listed classes in every course, rarest first', () => {
    const courses = buildCourses(classes, meta);
    expect(courses.map((c) => c.code)).toEqual(['6', '18', '21M', '21W', 'CMS']);
    const six = courses[0]!;
    expect(six).toMatchObject({ label: 'Course 6', emoji: '💻', name: 'Electrical Engineering and Computer Science' });
    expect(six.slots.map((s) => s.number)).toEqual(['6.1220', '6.3900', '6.100A']);
    const math = courses[1]!;
    expect(math.label).toBe('Course 18');
    expect(math.slots.map((s) => [s.number, s.others])).toEqual([
      ['18.410', ['6.1220']],
      ['18.01', []],
    ]);
    expect(courses.find((c) => c.code === '21W')!.slots[0]!.cls.id).toBe('CMS.100');
  });

  it('resolves aliases, merges them and keeps retired classes', () => {
    const index = numberIndex(classes);
    const col = resolveCollection(
      [
        { classId: '18.410', rollNumbers: [2], firstCollectedAt: '2026-12-02' },
        { classId: '6.1220', rollNumbers: [5], firstCollectedAt: '2026-12-05' },
        { classId: '6.999', rollNumbers: [1], firstCollectedAt: '2026-12-01' },
      ],
      index,
    );
    expect(col.byId.get('6.1220')).toEqual({ classId: '6.1220', rollNumbers: [2, 5], firstCollectedAt: '2026-12-02' });
    expect(col.retired.map((r) => r.classId)).toEqual(['6.999']);

    const courses = buildCourses(classes, meta);
    expect(courseProgress(courses[0]!, col)).toEqual({ collected: 1, total: 3 });
    expect(courseProgress(courses[1]!, col)).toEqual({ collected: 1, total: 2 });
    expect(tierProgress(classes, col).mythic).toEqual({ collected: 1, total: 1 });

    expect(timesCollected(col, index, '6.1220', 2)).toBe(1);
    expect(timesCollected(col, index, '18.410', 5)).toBe(2);
    expect(timesCollected(col, index, '18.01', 7)).toBe(1);
  });

  it('builds guest entries from history and counts repeats', () => {
    const history = [
      { date: '2026-12-03', classId: '18.01' },
      { date: '2026-12-01', classId: '18.01' },
      { date: '2026-12-02', classId: '6.3900' },
    ];
    expect(entriesFromHistory(history)).toEqual([
      { classId: '18.01', rollNumbers: [1, 3], firstCollectedAt: '2026-12-01' },
      { classId: '6.3900', rollNumbers: [2], firstCollectedAt: '2026-12-02' },
    ]);
    const index = numberIndex(classes);
    expect(timesInHistory(history, history[0]!, index)).toBe(2);
    expect(timesInHistory(history, history[1]!, index)).toBe(1);
  });

  it('covers every class in the real dataset', async () => {
    const { readFileSync } = await import('node:fs');
    const real = JSON.parse(readFileSync('public/data/classes.json', 'utf8')) as ClassRecord[];
    const realMeta = JSON.parse(readFileSync('public/data/meta.json', 'utf8')) as Meta;
    const courses = buildCourses(real, realMeta);
    const ids = new Set(courses.flatMap((c) => c.slots.map((s) => s.cls.id)));
    expect(ids.size).toBe(real.length);
    expect(courses.reduce((n, c) => n + c.slots.length, 0)).toBe(real.length + real.reduce((n, c) => n + c.al.length, 0));
    for (const c of courses) for (let i = 1; i < c.slots.length; i++) expect(c.slots[i - 1]!.cls.ep).toBeGreaterThanOrEqual(c.slots[i]!.cls.ep);
  });
});
