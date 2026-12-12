// /privacy (§5): RNGdle's sections, rewritten for what MITdle actually does.
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { apiEnabled } from '../api/config';

function H({ children }: { children: ReactNode }) {
  return <h2 className="type-section-title mt-8 text-prose">{children}</h2>;
}

function List({ children }: { children: ReactNode }) {
  return <ul className="mt-3 list-disc space-y-2 pl-5 text-prose-body">{children}</ul>;
}

export default function Privacy() {
  return (
    <div className="mx-auto max-w-md px-[var(--space-page-gutter)] py-10 text-left">
      <h1 className="type-page-title text-prose">Privacy</h1>
      <p className="mt-4 text-prose-body">
        MITdle is a small student project. It collects as little as it can to run accounts, friends and leaderboards, and
        nothing else.
      </p>

      {!apiEnabled && (
        <p className="mt-4 rounded-lg border border-outline bg-surface-dim p-3 text-sm text-prose-body">
          This copy of MITdle runs without accounts. Your rolls are stored only in this browser and nothing is sent to a
          server. The rest of this page describes the version with accounts.
        </p>
      )}

      <H>What we collect</H>
      <List>
        <li>
          <strong>A hash of your email.</strong> When you sign in we compute a keyed HMAC-SHA256 of your lower-cased email
          with a secret only the server knows, and store that. Your actual address is used once, to send the sign-in link,
          and is never stored or logged.
        </li>
        <li>
          <strong>Your display name and friend code.</strong> Your display name is public: it appears on leaderboards,
          the feed and your profile. Your friend code is shown only to you, to share with people you want to add.
        </li>
        <li>
          <strong>What you do in the game.</strong> Your daily rolls (class, EP, tier, badges), badge counts, achievements,
          friends, friend requests, hearts and notifications. Rolls, badges and achievements show on your public profile.
        </li>
        <li>
          <strong>Session details.</strong> A keyed hash of your IP address and browser user agent, stored with each
          sign-in session, plus when it was created and last used. We use the IP hash to rate-limit sign-in emails.
        </li>
        <li>
          <strong>Push subscriptions,</strong> only if you turn on notifications: the endpoint and keys your browser gives
          us to deliver them.
        </li>
      </List>

      <H>What we don't collect</H>
      <List>
        <li>No passwords. Sign-in is by emailed link only.</li>
        <li>No plaintext email addresses, IP addresses or user agents.</li>
        <li>No analytics, ads, trackers or third-party cookies. Fonts are served from MITdle itself.</li>
        <li>No selling or sharing of data with anyone.</li>
      </List>

      <H>How we protect it</H>
      <List>
        <li>
          One first-party cookie, <code className="font-mono text-sm">mitdle_session</code>: httpOnly, SameSite=Lax and
          Secure over HTTPS. It holds a random token; the server stores only a keyed hash of it.
        </li>
        <li>Sign-in links expire after 5 minutes and work once. Sessions expire after 30 days without a visit.</li>
        <li>Used and expired sign-in links are deleted hourly. Notifications are deleted after 90 days.</li>
        <li>Sign-in emails go through our email provider, which sees the address only to deliver the message.</li>
        <li>
          Your browser's local storage keeps a few preferences (theme, whether you've seen the intro) and, if you play
          without an account, your guest rolls. That data never leaves your device.
        </li>
      </List>

      <H>Your rights</H>
      <List>
        <li>
          Change your display name or email any time in{' '}
          <Link to="/settings" className="underline">
            Settings
          </Link>
          .
        </li>
        <li>
          Delete your account from Settings. Deletion is immediate and permanent: your account and every roll, badge,
          achievement, friendship, heart, notification and session tied to it are removed at once.
        </li>
        <li>Sign out to end the session on this device.</li>
      </List>

      <p className="type-meta mt-8 text-prose-3">
        Questions? Open an issue on{' '}
        <a className="underline" href="https://github.com/peterpetep/MITdle" target="_blank" rel="noreferrer">
          GitHub
        </a>
        . Not affiliated with RNGdle or MIT.
      </p>
    </div>
  );
}
