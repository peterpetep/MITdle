// The localStorage daily game (static mode, and guests in server mode).
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Home from './Home';
import { DexTag, ResultScreen, RevealResult } from '../components';
import { numberIndex, timesInHistory } from '../shared/dex';
import { readStore } from '../game/storage';
import {
  AlreadyRolledError,
  buildShareText,
  getToday,
  lastRollBefore,
  loadData,
  rollToday,
  toRollView,
  useDayRollover,
  type GameData,
  type HistoryEntry,
} from '../game';
import type { ClassRecord, RollView } from '../shared/types';

export const SITE_URL: string =
  import.meta.env.VITE_SITE_URL ?? (typeof location !== 'undefined' ? location.origin + import.meta.env.BASE_URL : '');

type Mode =
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'home' }
  | { kind: 'result'; view: RollView; entry: HistoryEntry; animate: boolean };

export interface LocalGameProps {
  /** Replaces Home's "Your last roll" card (server mode shows today's best roll). */
  aside?: ReactNode;
  /** Shown under the result screen (server mode: the guest sign-up note). */
  note?: ReactNode;
}

export default function LocalGame({ aside, note }: LocalGameProps = {}) {
  const [data, setData] = useState<GameData | null>(null);
  const [mode, setMode] = useState<Mode>({ kind: 'loading' });
  const [homeKey, setHomeKey] = useState(0);
  const entryRef = useRef<HistoryEntry | null>(null);

  const showInitial = useCallback((d: GameData) => {
    const today = getToday();
    setMode(today ? { kind: 'result', view: toRollView(today, d.classes, d.meta), entry: today, animate: false } : { kind: 'home' });
  }, []);

  useEffect(() => {
    loadData()
      .then((d) => {
        setData(d);
        showInitial(d);
      })
      .catch((e) => {
        console.error(e);
        setMode({ kind: 'error' });
      });
  }, [showInitial]);

  // Back to Home at New York midnight.
  useEffect(() => {
    if (!data) return;
    return useDayRollover(() => {
      entryRef.current = null;
      setHomeKey((k) => k + 1);
      showInitial(data);
    });
  }, [data, showInitial]);

  const roll = useCallback(async (): Promise<ClassRecord> => {
    if (!data) throw new Error('data not loaded');
    let entry: HistoryEntry;
    try {
      entry = rollToday(data.classes, data.meta);
    } catch (e) {
      if (e instanceof AlreadyRolledError) entry = e.entry;
      else throw e;
    }
    entryRef.current = entry;
    return toRollView(entry, data.classes, data.meta).cls;
  }, [data]);

  const onRevealDone = useCallback(() => {
    if (!data || !entryRef.current) return;
    setMode({ kind: 'result', view: toRollView(entryRef.current, data.classes, data.meta), entry: entryRef.current, animate: true });
  }, [data]);

  const lastRoll = useMemo(() => {
    if (!data) return null;
    const e = lastRollBefore();
    return e ? toRollView(e, data.classes, data.meta).cls : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, homeKey]);

  const index = useMemo(() => (data ? numberIndex(data.classes) : null), [data]);

  if (mode.kind === 'loading') return null;
  if (mode.kind === 'error')
    return <p className="p-8 text-center text-prose-2">Couldn't load class data. Refresh to try again.</p>;
  if (mode.kind === 'home' || !data)
    return <Home key={homeKey} roll={roll} onRevealDone={onRevealDone} lastRoll={lastRoll} meta={data?.meta ?? null} aside={aside} />;

  const shareText = buildShareText(mode.view.cls, mode.view.meta, SITE_URL);
  const onNewDay = () => {
    setHomeKey((k) => k + 1);
    showInitial(data);
  };
  const dexNote = index && (
    <DexTag times={timesInHistory(readStore().history, mode.entry, index)} classId={mode.view.cls.id} dexBase="/dex" />
  );
  return (
    <>
      {mode.animate ? (
        <RevealResult view={mode.view} shareText={shareText} onNewDay={onNewDay} dexNote={dexNote} />
      ) : (
        <ResultScreen view={mode.view} shareText={shareText} onNewDay={onNewDay} dexNote={dexNote} />
      )}
      {note}
    </>
  );
}
