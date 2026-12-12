import { decodeCursor, encodeCursor } from '../src/lib/cursor';

export function cursorRoundTrip(): boolean {
  const k = { createdAt: new Date('2026-12-10T12:00:00.123Z'), id: '00000000-0000-4000-8000-000000000001' };
  const d = decodeCursor(encodeCursor(k));
  return d?.id === k.id && d.createdAt.getTime() === k.createdAt.getTime();
}
