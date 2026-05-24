import { useState } from 'react';
import { Role, type PrivateRolePacket, type PublicGameState } from '@avalon/shared';
import { useEmit } from '../../socket/hooks.js';
import { useAppStore } from '../../stores/store.js';

interface Props {
  game: PublicGameState;
  myPlayerId?: string;
  myRole?: PrivateRolePacket;
}

export default function AssassinPanel({ game, myPlayerId, myRole }: Props) {
  const emit = useEmit();
  const pushToast = useAppStore((s) => s.pushToast);
  const [target, setTarget] = useState<string>('');
  const [busy, setBusy] = useState(false);

  const isAssassin = myRole?.role === Role.ASSASSIN;
  const candidates = game.merlinTargetCandidates ?? [];

  const submit = async () => {
    if (!target) return;
    setBusy(true);
    try {
      await emit('assassin:guess_merlin', { targetPlayerId: target });
    } catch (err) {
      pushToast('error', (err as { message?: string }).message ?? 'Could not submit');
    } finally {
      setBusy(false);
    }
  };

  if (!isAssassin) {
    const assassin = game.players.find((p) => p.id === game.assassinId);
    return (
      <div className="card">
        <div className="text-xs uppercase tracking-wide text-amber-400">
          Assassin phase
        </div>
        <p className="text-slate-300">
          Good completed three missions. <span className="font-semibold">
            {assassin?.displayName ?? 'The Assassin'}
          </span>{' '}
          is choosing whom to strike\u2026
        </p>
      </div>
    );
  }

  return (
    <div className="card space-y-3">
      <div>
        <div className="text-xs uppercase tracking-wide text-amber-400">
          Assassin phase
        </div>
        <p className="text-slate-300 text-sm">
          Pick the player you believe is Merlin. A correct hit wins for evil; a
          miss gives the loyal servants the victory.
        </p>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {candidates.map((id) => {
          const p = game.players.find((pl) => pl.id === id);
          if (!p) return null;
          const sel = target === id;
          return (
            <button
              key={id}
              className={`p-2 rounded-md border ${
                sel
                  ? 'bg-red-700 border-red-400'
                  : 'bg-slate-900 border-slate-700 hover:border-red-400'
              } ${p.id === myPlayerId ? 'opacity-50 cursor-not-allowed' : ''}`}
              disabled={p.id === myPlayerId}
              onClick={() => setTarget(id)}
            >
              {p.displayName}
            </button>
          );
        })}
      </div>
      <div className="flex justify-end">
        <button
          className="btn-evil"
          disabled={!target || busy}
          onClick={submit}
        >
          Strike
        </button>
      </div>
    </div>
  );
}
