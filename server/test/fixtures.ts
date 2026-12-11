// Row factories for tests. Agents: add more here rather than in each test file.
import { createHash, randomBytes } from 'node:crypto';
import type { DB } from '../src/db/client';
import { rolls, users, type NewRoll, type NewUser } from '../src/db/schema';
import { FRIEND_CODE_ALPHABET } from '../src/types';

let n = 0;
const code = () => Array.from({ length: 8 }, () => FRIEND_CODE_ALPHABET[randomBytes(1)[0] % FRIEND_CODE_ALPHABET.length]).join('');

export async function makeUser(db: DB, over: Partial<NewUser> = {}) {
  n++;
  const [u] = await db
    .insert(users)
    .values({
      displayName: `user_${n}_${randomBytes(2).toString('hex')}`,
      emailHash: createHash('sha256').update(`user${n}@example.com${Math.random()}`).digest(),
      friendCode: code(),
      ...over,
    })
    .returning();
  return u;
}

export async function makeRoll(db: DB, userId: string, over: Partial<NewRoll> = {}) {
  const [r] = await db
    .insert(rolls)
    .values({
      userId,
      day: '2026-12-10',
      rollNumber: 1,
      classId: '18.701',
      title: 'Algebra I',
      ep: 1234,
      tier: 'rare',
      pc: 88.5,
      bp: 11.5,
      rk: 600,
      badges: ['DEPT_18'],
      scoring: ['DEPT_18'],
      dataVersion: 'test',
      ...over,
    })
    .returning();
  return r;
}
