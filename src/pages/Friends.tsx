import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Check, Copy, Flame, Search, UserPlus, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  ApiError,
  useAcceptFriend,
  useCancelFriendRequest,
  useDeclineFriend,
  useFriendRequests,
  useFriends,
  useRemoveFriend,
  useSendFriendRequest,
  useSession,
  useUserSearch,
  type FriendRequestView,
  type FriendView,
  type Me,
  type Relationship,
  type UserRef,
} from '../api';
import { EpPill, NumberCard, fmtInt } from '../components';
import { FRIEND_CODE_ALPHABET, LIMITS } from '../../server/src/types';
import { Avatar, PageShell, SignedOutNotice, UserLink } from './socialShared';

type Tab = 'friends' | 'requests' | 'add';
const TABS: { id: Tab; label: string }[] = [
  { id: 'friends', label: 'Friends' },
  { id: 'requests', label: 'Requests' },
  { id: 'add', label: 'Add' },
];

const errText = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);

/** Friends · Requests · Add (§7.1). Deep link: /friends?tab=requests. */
export default function Friends() {
  const session = useSession();
  if (session.isLoading) return null;
  if (session.data?.status !== 'signed_in') return <SignedOutNotice what="your friends" />;
  return <FriendsPage me={session.data.user} />;
}

function FriendsPage({ me }: { me: Me }) {
  const [params, setParams] = useSearchParams();
  const raw = params.get('tab');
  const tab: Tab = raw === 'requests' || raw === 'add' ? raw : 'friends';
  const requests = useFriendRequests();
  const incoming = requests.data?.incoming.length ?? 0;

  return (
    <PageShell title="Friends">
      <div role="tablist" className="mb-4 flex gap-1 rounded-xl border border-outline-subtle bg-surface p-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setParams(t.id === 'friends' ? {} : { tab: t.id }, { replace: true })}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
              tab === t.id ? 'bg-surface-raised text-prose shadow-sm' : 'text-prose-2 hover:text-prose'
            }`}
          >
            {t.label}
            {t.id === 'requests' && incoming > 0 && (
              <span className="rounded-full bg-rose-500 px-1.5 font-mono text-[0.625rem] leading-4 font-bold text-white">
                {incoming}
              </span>
            )}
          </button>
        ))}
      </div>
      {tab === 'friends' && <FriendsTab onAdd={() => setParams({ tab: 'add' }, { replace: true })} />}
      {tab === 'requests' && <RequestsTab />}
      {tab === 'add' && <AddTab me={me} />}
    </PageShell>
  );
}

// ── Friends ────────────────────────────────────────────────────────────────

function sortFriends(list: FriendView[]): FriendView[] {
  return [...list].sort((a, b) => {
    if (!!a.todayRoll !== !!b.todayRoll) return a.todayRoll ? -1 : 1;
    if (a.todayRoll && b.todayRoll && a.todayRoll.ep !== b.todayRoll.ep) return b.todayRoll.ep - a.todayRoll.ep;
    return a.user.displayName.localeCompare(b.user.displayName);
  });
}

function FriendsTab({ onAdd }: { onAdd: () => void }) {
  const friends = useFriends();
  if (friends.isLoading) return <ListSkeleton />;
  if (friends.isError) return <p className="py-8 text-center text-prose-2">Couldn't load your friends.</p>;
  const list = sortFriends(friends.data?.friends ?? []);
  if (list.length === 0) {
    return (
      <div className="rounded-xl border border-outline-subtle bg-surface p-8 text-center">
        <p className="text-prose-2">No friends yet.</p>
        <button onClick={onAdd} className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-prose underline">
          <UserPlus className="size-4" /> Add a friend
        </button>
      </div>
    );
  }
  return (
    <>
      <ul className="flex flex-col divide-y divide-outline-subtle rounded-xl border border-outline-subtle bg-surface">
        {list.map((f) => (
          <FriendRow key={f.user.id} friend={f} />
        ))}
      </ul>
      <p className="mt-2 text-right font-mono text-xs text-prose-3">
        {list.length} / {friends.data?.max ?? LIMITS.MAX_FRIENDS}
      </p>
    </>
  );
}

function FriendRow({ friend: f }: { friend: FriendView }) {
  const remove = useRemoveFriend();
  const [confirming, setConfirming] = useState(false);
  const today = f.todayRoll;
  const name = encodeURIComponent(f.user.displayName);
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <Avatar name={f.user.displayName} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <UserLink user={f.user} className="truncate" />
          {f.streak > 1 && (
            <span className="inline-flex items-center gap-0.5 font-mono text-xs font-bold text-orange-500" title={`${f.streak}-day streak`}>
              <Flame className="size-3.5" />
              {f.streak}
            </span>
          )}
        </div>
        <p className="font-mono text-xs text-prose-3">
          {fmtInt(f.lifetimeEp)} EP · {fmtInt(f.rollCount)} roll{f.rollCount === 1 ? '' : 's'}
        </p>
      </div>
      {today ? (
        <Link to={`/u/${name}/roll/${today.rollNumber}`} className="flex shrink-0 flex-col items-end gap-1">
          <NumberCard id={today.classId} tier={today.tier} size="sm" />
          <EpPill ep={today.ep} variant="ep" size="sm" />
        </Link>
      ) : (
        <span className="shrink-0 text-xs text-prose-3">No roll today</span>
      )}
      {confirming ? (
        <span className="flex shrink-0 items-center gap-1">
          <button
            onClick={() =>
              remove.mutate(f.user.id, {
                onSuccess: () => toast(`Removed ${f.user.displayName}`),
                onError: (e) => toast.error(errText(e, "Couldn't remove friend")),
              })
            }
            className="rounded-md bg-rose-500 px-2 py-1 text-xs font-bold text-white"
          >
            Remove
          </button>
          <button onClick={() => setConfirming(false)} aria-label="Keep friend" className="p-1 text-prose-3 hover:text-prose">
            <X className="size-4" />
          </button>
        </span>
      ) : (
        <button
          onClick={() => setConfirming(true)}
          aria-label={`Remove ${f.user.displayName}`}
          className="shrink-0 p-1 text-prose-3 hover:text-prose"
        >
          <X className="size-4" />
        </button>
      )}
    </li>
  );
}

// ── Requests ───────────────────────────────────────────────────────────────

function RequestsTab() {
  const requests = useFriendRequests();
  const accept = useAcceptFriend();
  const decline = useDeclineFriend();
  const cancel = useCancelFriendRequest();
  if (requests.isLoading) return <ListSkeleton />;
  if (requests.isError) return <p className="py-8 text-center text-prose-2">Couldn't load requests.</p>;
  const { incoming = [], outgoing = [] } = requests.data ?? {};
  const onErr = (e: unknown) => toast.error(errText(e, 'Something went wrong'));

  return (
    <div className="flex flex-col gap-6">
      <RequestList
        title="Received"
        empty="No pending requests."
        items={incoming}
        actions={(r) => (
          <>
            <button
              onClick={() =>
                accept.mutate(r.id, { onSuccess: () => toast(`You and ${r.user.displayName} are now friends`), onError: onErr })
              }
              className="inline-flex items-center gap-1 rounded-md bg-prose px-2.5 py-1 text-xs font-bold text-site-bg"
            >
              <Check className="size-3.5" /> Accept
            </button>
            <button
              onClick={() => decline.mutate(r.id, { onError: onErr })}
              className="rounded-md border border-outline px-2.5 py-1 text-xs font-medium text-prose-2 hover:text-prose"
            >
              Decline
            </button>
          </>
        )}
      />
      <RequestList
        title="Sent"
        empty="No sent requests."
        items={outgoing}
        actions={(r) => (
          <button
            onClick={() => cancel.mutate(r.id, { onError: onErr })}
            className="rounded-md border border-outline px-2.5 py-1 text-xs font-medium text-prose-2 hover:text-prose"
          >
            Cancel
          </button>
        )}
      />
    </div>
  );
}

function RequestList({
  title,
  empty,
  items,
  actions,
}: {
  title: string;
  empty: string;
  items: FriendRequestView[];
  actions: (r: FriendRequestView) => React.ReactNode;
}) {
  return (
    <section>
      <h2 className="type-meta mb-2 text-prose-3 uppercase">{title}</h2>
      {items.length === 0 ? (
        <p className="text-sm text-prose-3">{empty}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-outline-subtle rounded-xl border border-outline-subtle bg-surface">
          {items.map((r) => (
            <li key={r.id} className="flex items-center gap-3 px-4 py-3">
              <Avatar name={r.user.displayName} />
              <UserLink user={r.user} className="min-w-0 flex-1 truncate" />
              <span className="flex shrink-0 items-center gap-1.5">{actions(r)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// ── Add ────────────────────────────────────────────────────────────────────

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return v;
}

const cleanCode = (s: string) =>
  s
    .toUpperCase()
    .split('')
    .filter((ch) => FRIEND_CODE_ALPHABET.includes(ch))
    .join('')
    .slice(0, LIMITS.FRIEND_CODE_LENGTH);

function AddTab({ me }: { me: Me }) {
  const send = useSendFriendRequest();
  const [code, setCode] = useState('');
  const [query, setQuery] = useState('');
  const q = useDebounced(query.trim(), 300);
  const search = useUserSearch(q);

  const onSent = (r: Awaited<ReturnType<typeof send.mutateAsync>>, name?: string) =>
    toast(
      r.status === 'accepted'
        ? `You and ${r.friend.displayName} are now friends`
        : `Request sent to ${name ?? r.request.user.displayName}`,
    );
  const onErr = (e: unknown) => toast.error(errText(e, "Couldn't send the request"));

  const submitCode = (e: React.FormEvent) => {
    e.preventDefault();
    if (code.length !== LIMITS.FRIEND_CODE_LENGTH) return;
    send.mutate({ friendCode: code }, { onSuccess: (r) => (onSent(r), setCode('')), onError: onErr });
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(me.friendCode);
      toast('Friend code copied');
    } catch {
      toast.error("Couldn't copy. Select the code instead.");
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-xl border border-outline-subtle bg-surface p-4">
        <h2 className="type-meta text-prose-3 uppercase">Your friend code</h2>
        <div className="mt-2 flex items-center gap-2">
          <code className="flex-1 font-mono text-2xl font-bold tracking-[0.2em] text-prose select-all">{me.friendCode}</code>
          <button
            onClick={copy}
            className="inline-flex items-center gap-1.5 rounded-md border border-outline px-3 py-1.5 text-sm font-medium text-prose-2 hover:text-prose"
          >
            <Copy className="size-4" /> Copy
          </button>
        </div>
        <p className="mt-1 text-xs text-prose-3">Share it so friends can add you.</p>
      </section>

      <section>
        <h2 className="type-meta mb-2 text-prose-3 uppercase">Enter a friend code</h2>
        <form onSubmit={submitCode} className="flex gap-2">
          <input
            value={code}
            onChange={(e) => setCode(cleanCode(e.target.value))}
            placeholder="ABCD2345"
            aria-label="Friend code"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            className="min-w-0 flex-1 rounded-lg border border-outline bg-surface px-3 py-2 font-mono tracking-[0.15em] text-prose uppercase placeholder:text-prose-3"
          />
          <button
            type="submit"
            disabled={code.length !== LIMITS.FRIEND_CODE_LENGTH || send.isPending}
            className="rounded-lg bg-prose px-4 py-2 text-sm font-bold text-site-bg disabled:opacity-40"
          >
            Add
          </button>
        </form>
      </section>

      <section>
        <h2 className="type-meta mb-2 text-prose-3 uppercase">Search by name</h2>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-prose-3" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value.slice(0, LIMITS.DISPLAY_NAME_MAX))}
            placeholder="Display name"
            aria-label="Search by display name"
            autoComplete="off"
            className="w-full rounded-lg border border-outline bg-surface py-2 pr-3 pl-9 text-prose placeholder:text-prose-3"
          />
        </div>
        {q.length >= LIMITS.USER_SEARCH_MIN_CHARS && (
          <div className="mt-2">
            {search.isLoading ? (
              <p className="text-sm text-prose-3">Searching…</p>
            ) : search.isError ? (
              <p className="text-sm text-prose-3">{errText(search.error, 'Search failed')}</p>
            ) : (search.data?.users.length ?? 0) === 0 ? (
              <p className="text-sm text-prose-3">No one by that name.</p>
            ) : (
              <ul className="flex flex-col divide-y divide-outline-subtle rounded-xl border border-outline-subtle bg-surface">
                {search.data!.users.map((u) => (
                  <li key={u.id} className="flex items-center gap-3 px-4 py-2.5">
                    <Avatar name={u.displayName} size="sm" />
                    <UserLink user={u} className="min-w-0 flex-1 truncate" />
                    <RelationButton
                      user={u}
                      relationship={u.relationship}
                      busy={send.isPending}
                      onAdd={() =>
                        send.mutate({ userId: u.id }, { onSuccess: (r) => onSent(r, u.displayName), onError: onErr })
                      }
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

function RelationButton({
  relationship,
  busy,
  onAdd,
}: {
  user: UserRef;
  relationship: Relationship;
  busy: boolean;
  onAdd: () => void;
}) {
  if (relationship === 'friend') return <span className="text-xs font-medium text-emerald-600">Friends</span>;
  if (relationship === 'outgoing') return <span className="text-xs text-prose-3">Requested</span>;
  if (relationship === 'self') return null;
  return (
    <button
      onClick={onAdd}
      disabled={busy}
      className="inline-flex items-center gap-1 rounded-md bg-prose px-2.5 py-1 text-xs font-bold text-site-bg disabled:opacity-40"
    >
      {relationship === 'incoming' ? (
        <>
          <Check className="size-3.5" /> Accept
        </>
      ) : (
        <>
          <UserPlus className="size-3.5" /> Add
        </>
      )}
    </button>
  );
}

function ListSkeleton() {
  return (
    <ul className="flex flex-col gap-2" aria-hidden>
      {[0, 1, 2].map((i) => (
        <li key={i} className="h-14 animate-pulse rounded-xl border border-outline-subtle bg-surface" />
      ))}
    </ul>
  );
}
