// Server-mode daily game (§10 "Home"). Signed in: the server rolls (POST /api/rolls) and the
// existing reveal plays from the returned record. Signed out: the localStorage guest game,
// plus today's best roll and the sign-up note. Guest rolls never carry over to an account.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import Home from './Home';
import LocalGame from './LocalGame';
import { DexTag, HeartPill, ResultScreen, RevealResult, RollSummaryCard } from '../components';
import {
  buildShareText,
  loadData,
  msUntilNextDay,
  toRollView,
  useDayRollover,
  type GameData,
  type HistoryEntry,
} from '../game';
import type { ClassRecord, RollView as GameRollView } from '../shared/types';
import { api, ApiError, qk, useDex, useHome, useMe, useSession } from '../api';
import { numberIndex, resolveCollection, timesCollected } from '../shared/dex';
import type { HomeResponse, HomeShowcaseResponse, RollActivity, RollView as ApiRollView } from '../api';

/** Server roll record → the client's RollView (snapshot fields win; text and aliases from current data). */
export function viewFromServer(r: ApiRollView, lifetimeEp: number, data: GameData): GameRollView {
  const entry: HistoryEntry = {
    date: r.day,
    classId: r.classId,
    snapshot: { title: r.title, badges: r.badges, scoring: r.scoring, ep: r.ep, tier: r.tier, pc: r.pc, bp: r.bp, rk: r.rk },
    dataVersion: r.dataVersion,
  };
  return { ...toRollView(entry, data.classes, data.meta), lifetimeEp, msUntilNext: msUntilNextDay() };
}

function useGameData(): GameData | null | 'error' {
  const [data, setData] = useState<GameData | null | 'error'>(null);
  useEffect(() => {
    loadData().then(setData, (e) => {
      console.error(e);
      setData('error');
    });
  }, []);
  return data;
}

const LoadError = () => <p className="p-8 text-center text-prose-2">Couldn't load class data. Refresh to try again.</p>;

/** "Today's best roll" + "N rolls today" (RNGdle home card). */
export function TodayBestCard({ best, rollsToday, data }: { best: RollActivity | null; rollsToday: number; data: GameData | null }) {
  const count = `${rollsToday.toLocaleString('en-US')} ${rollsToday === 1 ? 'roll' : 'rolls'} today`;
  if (!best) {
    return (
      <section className="w-full rounded-lg border border-outline bg-surface px-4 py-3 text-left">
        <div className="type-meta tracking-[var(--type-label-tracking)] text-prose-3 uppercase">Today's best roll</div>
        <p className="mt-1 text-sm text-prose-2">No rolls yet today. Be the first.</p>
      </section>
    );
  }
  return (
    <RollSummaryCard
      label={
        <Link to="/leaderboard" className="hover:text-prose">
          Today's best roll
        </Link>
      }
      labelRight={count}
      classId={best.classId}
      title={best.title}
      tier={best.tier}
      badges={best.badges}
      ep={best.ep}
      meta={data?.meta ?? null}
      subtitle={
        <>
          by{' '}
          <Link to={`/u/${encodeURIComponent(best.user.displayName)}`} className="font-semibold text-prose-2 hover:text-prose">
            {best.user.displayName}
          </Link>
        </>
      }
      footer={<HeartPill rollId={best.id} count={best.heartCount} hearted={best.hasHearted} />}
    />
  );
}

function SignedInGame() {
  const qc = useQueryClient();
  const data = useGameData();
  const home = useHome(true);
  const h = home.data as HomeResponse | undefined;
  const me = useMe();
  const dex = useDex(me?.displayName ?? null);
  const index = useMemo(() => (data && data !== 'error' ? numberIndex(data.classes) : null), [data]);
  const collection = useMemo(() => (index && dex.data ? resolveCollection(dex.data.entries, index) : null), [index, dex.data]);
  const [homeKey, setHomeKey] = useState(0);
  const [rolling, setRolling] = useState(false);
  const [played, setPlayed] = useState<{ roll: ApiRollView; lifetimeEp: number } | null>(null);
  const rolled = useRef<{ roll: ApiRollView; lifetimeEp: number } | null>(null);

  const reset = useCallback(() => {
    rolled.current = null;
    setPlayed(null);
    setRolling(false);
    setHomeKey((k) => k + 1);
    void qc.invalidateQueries({ queryKey: qk.home });
  }, [qc]);

  useEffect(() => useDayRollover(reset), [reset]);

  const roll = useCallback(async (): Promise<ClassRecord> => {
    if (!data || data === 'error') throw new Error('data not loaded');
    setRolling(true);
    try {
      let res: { roll: ApiRollView; lifetimeEp: number };
      try {
        res = await api.rolls.create();
      } catch (e) {
        if (e instanceof ApiError && e.code === 'already_rolled') res = e.body as unknown as { roll: ApiRollView; lifetimeEp: number };
        else throw e;
      }
      rolled.current = res;
      return viewFromServer(res.roll, res.lifetimeEp, data).cls;
    } catch (e) {
      setRolling(false);
      throw e;
    }
  }, [data]);

  const onRevealDone = useCallback(() => {
    if (!rolled.current) return;
    setPlayed(rolled.current);
    void qc.invalidateQueries({ queryKey: ['leaderboard'] });
    if (me) void qc.invalidateQueries({ queryKey: qk.dex(me.displayName) });
    void qc.invalidateQueries({ queryKey: qk.home });
  }, [qc, me]);

  if (data === 'error' || home.isError) return <LoadError />;
  if (!data || !h) return null;

  const shown = played ?? (h.todayRoll && !rolling ? { roll: h.todayRoll, lifetimeEp: h.lifetimeEp } : null);
  if (shown) {
    const view = viewFromServer(shown.roll, shown.lifetimeEp, data);
    const shareText = buildShareText(view.cls, view.meta, location.origin + shown.roll.permalink);
    const dexNote = me && index && collection && (
      <DexTag
        times={timesCollected(collection, index, shown.roll.classId, shown.roll.rollNumber)}
        classId={view.cls.id}
        dexBase={`/u/${encodeURIComponent(me.displayName)}/dex`}
      />
    );
    return played ? (
      <RevealResult view={view} shareText={shareText} onNewDay={reset} dexNote={dexNote} />
    ) : (
      <ResultScreen view={view} shareText={shareText} onNewDay={reset} dexNote={dexNote} />
    );
  }
  return (
    <Home
      key={homeKey}
      roll={roll}
      onRevealDone={onRevealDone}
      meta={data.meta}
      aside={<TodayBestCard best={h.todayBestRoll} rollsToday={h.rollsToday} data={data} />}
    />
  );
}

function GuestNote() {
  return (
    <p className="mx-auto max-w-md px-[var(--space-page-gutter)] pb-8 text-center text-sm text-prose-2">
      <Link to="/signin" className="font-semibold text-prose underline underline-offset-2">
        Sign up
      </Link>{' '}
      to save future rolls — this one can't be saved.
    </p>
  );
}

function GuestGame() {
  const showcase = useHome(false);
  const s = showcase.data as HomeShowcaseResponse | undefined;
  const [data, setData] = useState<GameData | null>(null);
  useEffect(() => {
    loadData().then(setData, () => {});
  }, []);
  return (
    <LocalGame
      aside={s ? <TodayBestCard best={s.todayBestRoll} rollsToday={s.rollsToday} data={data} /> : undefined}
      note={<GuestNote />}
    />
  );
}

export default function ServerGame() {
  const session = useSession();
  if (session.isPending) return null;
  // Until auth is reachable (or on any session error) treat the visitor as a guest.
  return session.data?.status === 'signed_in' ? <SignedInGame /> : <GuestGame />;
}
