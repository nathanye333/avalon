import { useCallback } from 'react';
import type { ClientToServerEvents } from '@avalon/shared';
import { emit, getSocket } from './client.js';

type DropLast<T extends unknown[]> = T extends [...infer Head, unknown]
  ? Head
  : [];

type EmitArgs<E extends keyof ClientToServerEvents> = DropLast<
  Parameters<ClientToServerEvents[E]>
>;

export function useEmit() {
  return useCallback(
    <E extends keyof ClientToServerEvents>(
      event: E,
      ...args: EmitArgs<E>
    ): Promise<unknown> => {
      const socket = getSocket();
      return emit(socket, event, ...args);
    },
    []
  );
}
