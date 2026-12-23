import { hashPassword } from 'better-auth/crypto';
import { db } from '@/server/db';
import { account, user } from '@/server/db/schema';

const newId = () => crypto.randomUUID().replaceAll('-', '');

/** Creates a sign-in account (username + password). `role: 'admin'` = platform super-admin. */
export async function createUser(u: {
   name: string;
   username: string;
   email: string;
   password: string;
   role?: 'admin' | 'user';
}) {
   const userId = newId();
   await db.insert(user).values({
      id: userId,
      name: u.name,
      email: u.email,
      emailVerified: true,
      username: u.username.toLowerCase(),
      displayUsername: u.username,
      role: u.role ?? 'user',
   });
   await db.insert(account).values({
      id: newId(),
      accountId: userId,
      providerId: 'credential',
      userId,
      password: await hashPassword(u.password),
      updatedAt: new Date(),
   });
   return userId;
}

/** A readable one-time password (no look-alike characters), handed over once to the new user. */
export function temporaryPassword(length = 14) {
   const alphabet = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';
   const bytes = crypto.getRandomValues(new Uint8Array(length));
   return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}
