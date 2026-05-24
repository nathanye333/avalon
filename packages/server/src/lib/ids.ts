import { randomBytes } from 'node:crypto';

/** Long, unguessable session token. */
export function newSessionToken(): string {
  return randomBytes(24).toString('base64url');
}
