import { useState } from 'react';
import { Role, RoomStatus, Side, type PublicGameState } from '@avalon/shared';
import { END_REASON_LABELS, useAppStore } from '../../stores/store.js';
import { useEmit } from '../../socket/hooks.js';
import { loadSession } from '../../lib/session.js';

const ROLE_LABELS: Record<Role, string> = {
  [Role.MERLIN]: 'Merlin',
  [Role.PERCIVAL]: 'Percival',
  [Role.LOYAL_SERVANT]: 'Loyal Servant',
  [Role.MORDRED]: 'Mordred',
  [Role.MORGANA]: 'Morgana',
  [Role.OBERON]: 'Oberon',
  [Role.ASSASSIN]: 'Assassin',
  [Role.MINION]: 'Minion',
};

interface Props {
  game: PublicGameState;
}

export default function GameOverPanel({ game }: Props) {
  const room = useAppStore((s) => s.room);
  const pushToast = useAppStore((s) => s.pushToast);
  const emit = useEmit();
  const [busy, setBusy] = useState(false);

  const session = loadSession();
  const isHost = session?.playerId === room?.hostId;
  const inLobby = room?.status === RoomStatus.LOBBY;

  const winner = game.winner;
  const reveal = game.fullReveal ?? [];
  const reason = game.endReason ? END_REASON_LABELS[game.endReason] : '';

  async function onReplay() {
    setBusy(true);
    try {
      await emit('room:replay');
      pushToast('success', 'Back in the lobby — start another round when ready.');
    } catch (err) {
      pushToast('error', (err as { message?: string }).message ?? 'Could not replay');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className={`card border-2 ${
        winner === Side.GOOD ? 'border-blue-500' : 'border-red-500'
      } space-y-3`}
    >
      <header>
        <div className="text-xs uppercase tracking-wide text-slate-400">
          Game over
        </div>
        <h2
          className={`text-3xl font-bold ${
            winner === Side.GOOD ? 'text-blue-400' : 'text-red-400'
          }`}
        >
          {winner === Side.GOOD ? 'Good wins!' : 'Evil wins!'}
        </h2>
        <p className="text-slate-300">{reason}</p>
      </header>
      <div>
        <div className="text-xs uppercase tracking-wide text-slate-400 mb-1">
          Full reveal
        </div>
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          {reveal.map(({ playerId, role }) => {
            const p = game.players.find((pl) => pl.id === playerId);
            const evilSet: Role[] = [
              Role.MORDRED,
              Role.MORGANA,
              Role.OBERON,
              Role.ASSASSIN,
              Role.MINION,
            ];
            const evil = evilSet.includes(role);
            return (
              <li
                key={playerId}
                className={`px-2 py-1 rounded border text-sm ${
                  evil
                    ? 'bg-red-900/30 border-red-700'
                    : 'bg-blue-900/30 border-blue-700'
                }`}
              >
                <span className="font-medium">{p?.displayName ?? playerId}</span>
                <span className="text-slate-400"> — {ROLE_LABELS[role]}</span>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="pt-2 border-t border-slate-700 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        {inLobby ? (
          <p className="text-sm text-emerald-400">
            Lobby is ready. {isHost ? 'Start the next game when everyone is set.' : 'Waiting for the host to start.'}
          </p>
        ) : isHost ? (
          <button
            type="button"
            className="btn-primary"
            disabled={busy}
            onClick={onReplay}
          >
            {busy ? 'Returning to lobby…' : 'Play again'}
          </button>
        ) : (
          <p className="text-sm text-slate-400">
            Waiting for the host to start another round…
          </p>
        )}
      </div>
    </div>
  );
}
