import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import { api, currentPushSubscription, pushSupported, qk, subscribePush, unsubscribePush, useConfig } from '../api';

/**
 * Settings → "Push notifications" (§7.5). On: asks permission, subscribes this browser
 * and sets push_enabled. Off: removes this browser's subscription and clears it.
 */
export function PushToggle({ pushEnabled }: { pushEnabled: boolean }) {
  const config = useConfig();
  const qc = useQueryClient();
  const [subscribed, setSubscribed] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const supported = pushSupported();

  useEffect(() => {
    void currentPushSubscription().then((s) => setSubscribed(!!s));
  }, []);

  const on = pushEnabled && !!subscribed;
  const vapid = config.data?.vapidPublicKey ?? null;

  const flip = async () => {
    setBusy(true);
    try {
      if (on) {
        await unsubscribePush();
        await api.user.updateProfile({ pushEnabled: false });
        setSubscribed(false);
      } else {
        const r = await subscribePush(vapid);
        if (r === 'denied') toast.error('Notifications are blocked for this site in your browser settings.');
        else if (r === 'unconfigured') toast.error('Push notifications are not set up on this server.');
        else if (r === 'unsupported') toast.error("This browser doesn't support push notifications.");
        if (r !== 'subscribed') return;
        if (!pushEnabled) await api.user.updateProfile({ pushEnabled: true });
        setSubscribed(true);
      }
      void qc.invalidateQueries({ queryKey: qk.session });
    } catch (e) {
      console.error(e);
      toast.error("Couldn't change push notifications");
    } finally {
      setBusy(false);
    }
  };

  const disabled = !supported || !vapid || busy || subscribed === null;
  return (
    <label className="flex items-center justify-between gap-4">
      <span>
        <span className="block text-sm font-medium text-prose">Push notifications</span>
        <span className="block text-xs text-prose-3">
          {!supported
            ? "This browser doesn't support push."
            : !vapid
              ? 'Not set up on this server.'
              : 'Hearts and friend requests, on this device.'}
        </span>
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        disabled={disabled}
        onClick={flip}
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50 ${on ? 'bg-emerald-500' : 'bg-outline-strong'}`}
      >
        <span className={`absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-5' : ''}`} />
      </button>
    </label>
  );
}

export default PushToggle;
