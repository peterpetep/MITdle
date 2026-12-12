// Class dex routes: /u/:name/dex[/:course] (server data) and /dex[/:course] (guests, from
// localStorage; signed-in visitors are sent to their own /u/:name/dex).
import { useMemo } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { apiEnabled, useDex, useMe, useSession } from '../../api';
import { readStore } from '../../game/storage';
import { entriesFromHistory } from '../../shared/dex';
import { Loading, PageShell, ProfileHeader, QueryError, useGameData, userPath } from '../profile/shared';
import { DexCourseView, DexOverview, findCourse, useDexModel, type DexModel } from './DexViews';

function Body({ model, base, rollPath }: { model: DexModel; base: string; rollPath?: (n: number) => string }) {
  const { course: code } = useParams();
  if (!code) return <DexOverview model={model} coursePath={(c) => `${base}/${encodeURIComponent(c)}`} />;
  const course = findCourse(model, code);
  if (!course) return <p className="py-16 text-center text-prose-2">No course "{code}" in the catalog.</p>;
  return <DexCourseView model={model} course={course} backTo={base} rollPath={rollPath} />;
}

/** /u/:name/dex and /u/:name/dex/:course */
export function UserDex() {
  const { name = '' } = useParams();
  const q = useDex(name);
  const data = useGameData();
  const model = useDexModel(data, q.data?.entries);
  if (q.isError) return <QueryError error={q.error} />;
  if (!q.data || !model) return <Loading />;
  const display = q.data.user.displayName;
  return (
    <PageShell>
      <ProfileHeader name={display} title={q.data.user.title} />
      <Body model={model} base={userPath(display, '/dex')} rollPath={(n) => userPath(display, `/roll/${n}`)} />
    </PageShell>
  );
}

function GuestBanner() {
  return (
    <p className="mb-4 rounded-lg border border-outline bg-surface-raised px-3 py-2 text-xs text-prose-2">
      This dex is saved only in this browser. Rolls you make as a guest don't carry over to an account.
    </p>
  );
}

function LocalDex() {
  const data = useGameData();
  const entries = useMemo(() => entriesFromHistory(readStore().history), []);
  const model = useDexModel(data, entries);
  const { course } = useParams();
  if (!model) return <Loading />;
  return (
    <PageShell>
      <h1 className="type-page-title mb-6 text-prose">Class dex</h1>
      {!course && <GuestBanner />}
      <Body model={model} base="/dex" />
    </PageShell>
  );
}

function ServerDexRoute() {
  const session = useSession();
  const me = useMe();
  const { course } = useParams();
  if (session.isPending) return <Loading />;
  if (me) return <Navigate replace to={userPath(me.displayName, course ? `/dex/${encodeURIComponent(course)}` : '/dex')} />;
  return <LocalDex />;
}

/** /dex and /dex/:course */
export function DexRoute() {
  return apiEnabled ? <ServerDexRoute /> : <LocalDex />;
}
