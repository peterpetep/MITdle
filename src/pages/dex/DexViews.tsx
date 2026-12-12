// Class dex views shared by the signed-in (/u/:name/dex) and guest (/dex) pages.
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { TierPill } from '../../components';
import { TIERS, type ClassRecord, type Meta, type Tier } from '../../shared/types';
import { TIER_LABEL } from '../../shared/tiers';
import {
  buildCourses,
  courseProgress,
  numberIndex,
  resolveCollection,
  tierProgress,
  type Collection,
  type DexCourse,
  type DexEntry,
  type DexSlot,
  maskNumber,
} from '../../shared/dex';

const fmt = (n: number) => n.toLocaleString('en-US');
const tierColor = (t: Tier): CSSProperties => ({ borderColor: `var(--tier-${t})` });
const RARE_FIRST = [...TIERS].reverse();

export interface DexModel {
  classes: ClassRecord[];
  courses: DexCourse[];
  collection: Collection;
}

/** Courses and the resolved collection for one set of dex entries. */
export function useDexModel(data: { classes: ClassRecord[]; meta: Meta } | null, entries: DexEntry[] | undefined): DexModel | null {
  const courses = useMemo(() => (data ? buildCourses(data.classes, data.meta) : null), [data]);
  const index = useMemo(() => (data ? numberIndex(data.classes) : null), [data]);
  return useMemo(() => {
    if (!data || !courses || !index || !entries) return null;
    return { classes: data.classes, courses, collection: resolveCollection(entries, index) };
  }, [data, courses, index, entries]);
}

function Bar({ value, total, complete }: { value: number; total: number; complete?: boolean }) {
  const pct = total ? Math.max(value ? 2 : 0, Math.round((value / total) * 100)) : 0;
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-surface-raised">
      <div
        className={`h-full rounded-full ${complete ? 'bg-yellow-500' : 'bg-[var(--tier-uncommon)]'}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

const LABEL = 'type-meta font-bold uppercase tracking-[var(--type-label-tracking)] text-prose-3';

/** Dex home: overall and per-tier progress, then one card per course. */
export function DexOverview({
  model,
  coursePath,
  banner,
}: {
  model: DexModel;
  coursePath: (code: string) => string;
  banner?: ReactNode;
}) {
  const { classes, courses, collection } = model;
  const tiers = useMemo(() => tierProgress(classes, collection), [classes, collection]);
  const [onlyStarted, setOnlyStarted] = useState(false);
  const rows = courses.map((c) => ({ course: c, p: courseProgress(c, collection) }));
  const shown = onlyStarted ? rows.filter((r) => r.p.collected > 0) : rows;

  return (
    <>
      {banner}
      <section className="rounded-lg border border-outline bg-surface p-4">
        <div className="flex items-baseline justify-between gap-3">
          <div className={LABEL}>Classes collected</div>
          <div className="text-sm text-prose-2">
            <span className="font-mono text-lg font-bold text-prose">{fmt(collection.byId.size)}</span> / {fmt(classes.length)}
          </div>
        </div>
        <div className="mt-2">
          <Bar value={collection.byId.size} total={classes.length} />
        </div>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2" data-testid="dex-tiers">
          {RARE_FIRST.filter((t) => tiers[t]).map((t) => (
            <span key={t} className="inline-flex items-center gap-1.5">
              <TierPill tier={t} size="sm" />
              <span className="font-mono text-xs text-prose-2">
                {fmt(tiers[t].collected)}/{fmt(tiers[t].total)}
              </span>
            </span>
          ))}
        </div>
      </section>

      <div className="mt-8 mb-3 flex items-baseline justify-between">
        <h2 className={LABEL}>Courses</h2>
        <label className="flex items-center gap-1.5 text-xs text-prose-2">
          <input type="checkbox" checked={onlyStarted} onChange={(e) => setOnlyStarted(e.target.checked)} />
          Only courses I've started
        </label>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {shown.map(({ course, p }) => {
          const complete = p.collected === p.total;
          return (
            <Link
              key={course.code}
              to={coursePath(course.code)}
              data-course={course.code}
              className={`block rounded-lg border bg-surface p-3 hover:bg-surface-dim ${complete ? 'border-yellow-500 ring-1 ring-yellow-500' : 'border-outline'}`}
            >
              <div className="flex items-center gap-2">
                <span aria-hidden className="text-xl leading-none">
                  {course.emoji}
                </span>
                <span className="text-sm font-bold text-prose">{course.label}</span>
                <span className="ml-auto font-mono text-xs text-prose-2">
                  {complete ? 'Complete' : `${fmt(p.collected)}/${fmt(p.total)}`}
                </span>
              </div>
              <div className="mt-1 truncate text-xs text-prose-3">{course.name}</div>
              <div className="mt-2">
                <Bar value={p.collected} total={p.total} complete={complete} />
              </div>
            </Link>
          );
        })}
        {!shown.length && <p className="py-8 text-center text-sm text-prose-3 sm:col-span-2">No classes collected yet. Roll one today.</p>}
      </div>

      {collection.retired.length > 0 && (
        <>
          <h2 className={`${LABEL} mt-8 mb-3`}>Retired classes</h2>
          <p className="mb-2 text-xs text-prose-3">Rolled before they left the catalog. They stay in your dex.</p>
          <div className="flex flex-wrap gap-2">
            {collection.retired.map((e) => (
              <span key={e.classId} className="rounded-md border border-outline bg-surface px-2 py-1 font-mono text-xs text-prose-2">
                {e.classId}
                {e.rollNumbers.length > 1 && <span className="text-prose-3"> ×{e.rollNumbers.length}</span>}
              </span>
            ))}
          </div>
        </>
      )}
    </>
  );
}

function Slot({ slot, entry, rollPath }: { slot: DexSlot; entry: DexEntry | undefined; rollPath?: (n: number) => string }) {
  const { cls } = slot;
  if (!entry) {
    const hidden = maskNumber(slot.number);
    return (
      <div
        className="rounded-lg border-2 border-dashed bg-surface p-2.5 opacity-50"
        style={tierColor(cls.tr)}
        data-slot="hidden"
        aria-label={`${hidden}, not collected`}
      >
        <div className="font-mono text-sm font-bold text-prose-3">{hidden}</div>
        <div className="mt-0.5 text-xs text-prose-3">???</div>
        <TierPill tier={cls.tr} size="sm" className="mt-2" />
      </div>
    );
  }
  const n = entry.rollNumbers.length;
  const body = (
    <>
      <div className="flex items-baseline justify-between gap-1">
        <span className="font-mono text-sm font-bold text-prose">{slot.number}</span>
        {n > 1 && <span className="font-mono text-[0.625rem] text-prose-3">×{n}</span>}
      </div>
      <div className="mt-0.5 line-clamp-2 min-h-[2lh] text-xs leading-snug text-prose-2">{cls.t}</div>
      {slot.others.length > 0 && <div className="mt-0.5 truncate text-[0.625rem] text-prose-3">also {slot.others.join(', ')}</div>}
      <TierPill tier={cls.tr} size="sm" className="mt-1.5" />
    </>
  );
  const cn = 'block rounded-lg border-2 bg-surface p-2.5';
  return rollPath ? (
    <Link to={rollPath(entry.rollNumbers[0]!)} className={`${cn} hover:bg-surface-dim`} style={tierColor(cls.tr)} data-slot={slot.number}>
      {body}
    </Link>
  ) : (
    <div className={cn} style={tierColor(cls.tr)} data-slot={slot.number}>
      {body}
    </div>
  );
}

type Show = 'all' | 'collected' | 'missing';

/** One course: every slot, rarest first, in tier bands. */
export function DexCourseView({
  model,
  course,
  backTo,
  rollPath,
}: {
  model: DexModel;
  course: DexCourse;
  backTo: string;
  rollPath?: (n: number) => string;
}) {
  const { collection } = model;
  const [show, setShow] = useState<Show>('all');
  const p = courseProgress(course, collection);
  const bands = RARE_FIRST.map((tier) => {
    const all = course.slots.filter((s) => s.cls.tr === tier);
    const have = all.filter((s) => collection.byId.has(s.cls.id)).length;
    const slots = all.filter((s) => (show === 'all' ? true : collection.byId.has(s.cls.id) === (show === 'collected')));
    return { tier, total: all.length, have, slots };
  }).filter((b) => b.slots.length);

  return (
    <>
      <Link to={backTo} className="text-xs font-semibold text-prose-2 hover:underline">
        ← All courses
      </Link>
      <div className="mt-3 flex items-center gap-3">
        <span aria-hidden className="text-3xl leading-none">
          {course.emoji}
        </span>
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-prose">{course.label}</h2>
          <div className="truncate text-sm text-prose-3">{course.name}</div>
        </div>
        <div className="ml-auto text-right">
          <div className="font-mono text-lg font-bold text-prose">
            {fmt(p.collected)}/{fmt(p.total)}
          </div>
          <div className="type-meta text-prose-3">collected</div>
        </div>
      </div>
      <div className="mt-3">
        <Bar value={p.collected} total={p.total} complete={p.collected === p.total} />
      </div>

      <div className="mt-4 flex justify-end">
        <select
          value={show}
          onChange={(e) => setShow(e.target.value as Show)}
          className="rounded-md border border-outline bg-surface px-2 py-1 text-sm text-prose"
          aria-label="Show classes"
        >
          <option value="all">All classes</option>
          <option value="collected">Collected</option>
          <option value="missing">Not collected</option>
        </select>
      </div>

      {bands.map((b) => (
        <section key={b.tier} className="mt-6" data-band={b.tier}>
          <div className="mb-2 flex items-baseline justify-between">
            <h3 className={LABEL}>{TIER_LABEL[b.tier]}</h3>
            <span className="font-mono text-xs text-prose-3">
              {b.have}/{b.total}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
            {b.slots.map((s) => (
              <Slot key={s.number} slot={s} entry={collection.byId.get(s.cls.id)} rollPath={rollPath} />
            ))}
          </div>
        </section>
      ))}
      {!bands.length && <p className="py-12 text-center text-sm text-prose-3">Nothing here yet.</p>}
    </>
  );
}

export function findCourse(model: DexModel, code: string | undefined): DexCourse | undefined {
  return model.courses.find((c) => c.code.toLowerCase() === (code ?? '').toLowerCase());
}
