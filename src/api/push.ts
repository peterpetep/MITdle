// Browser side of web push (§7.5): service worker registration and the Push API
// subscription, mirrored to /api/push-subscriptions. Settings uses <PushToggle/>;
// sign-out should call `unsubscribePush()` before DELETE /api/auth.
import { api } from './endpoints';
import { apiEnabled } from './config';

export const SW_URL = '/sw.js';

export function pushSupported(): boolean {
  return (
    apiEnabled &&
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function registration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration(SW_URL);
  if (existing) return existing;
  await navigator.serviceWorker.register(SW_URL, { scope: '/' });
  return navigator.serviceWorker.ready;
}

/** The current browser subscription, if any. */
export async function currentPushSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration(SW_URL);
  return (await reg?.pushManager.getSubscription()) ?? null;
}

export type EnablePushResult = 'subscribed' | 'denied' | 'unsupported' | 'unconfigured';

/** Asks for permission, subscribes this browser and registers it with the server. */
export async function subscribePush(vapidPublicKey: string | null): Promise<EnablePushResult> {
  if (!pushSupported()) return 'unsupported';
  if (!vapidPublicKey) return 'unconfigured';
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return 'denied';
  const reg = await registration();
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
    });
  }
  const json = sub.toJSON();
  await api.push.subscribe({
    endpoint: sub.endpoint,
    keys: { p256dh: json.keys?.p256dh ?? '', auth: json.keys?.auth ?? '' },
  });
  return 'subscribed';
}

/** Removes this browser's subscription (server first, then the browser). Never throws. */
export async function unsubscribePush(): Promise<void> {
  try {
    const sub = await currentPushSubscription();
    if (!sub) return;
    await api.push.unsubscribe({ endpoint: sub.endpoint }).catch(() => {});
    await sub.unsubscribe();
  } catch (e) {
    console.warn('push unsubscribe failed', e);
  }
}
