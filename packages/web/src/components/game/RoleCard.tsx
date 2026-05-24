import { useEffect } from 'react';
import { Role, Side, type PrivateRolePacket, type PublicPlayer } from '@avalon/shared';
import { useAppStore } from '../../stores/store.js';

const ROLE_LABELS: Record<Role, string> = {
  [Role.MERLIN]: 'Merlin',
  [Role.PERCIVAL]: 'Percival',
  [Role.LOYAL_SERVANT]: 'Loyal Servant of Arthur',
  [Role.MORDRED]: 'Mordred',
  [Role.MORGANA]: 'Morgana',
  [Role.OBERON]: 'Oberon',
  [Role.ASSASSIN]: 'Assassin',
  [Role.MINION]: 'Minion of Mordred',
};

const ROLE_TAGLINES: Record<Role, string> = {
  [Role.MERLIN]: 'You see all evil except Mordred. Stay hidden \u2014 the Assassin will hunt for you.',
  [Role.PERCIVAL]: 'You see Merlin and Morgana, but cannot tell them apart.',
  [Role.LOYAL_SERVANT]: 'You see no one. Trust your instincts and your team.',
  [Role.MORDRED]: 'You are evil and hidden from Merlin himself.',
  [Role.MORGANA]: 'You are evil and appear as Merlin to Percival.',
  [Role.OBERON]: 'You are evil but unknown to your fellow evil; they do not know you.',
  [Role.ASSASSIN]: 'You are evil. If Good wins three missions, name Merlin to claim victory.',
  [Role.MINION]: 'You are evil. Sabotage three missions or follow your leader to identify Merlin.',
};

interface Props {
  packet: PrivateRolePacket;
  players: PublicPlayer[];
}

export default function RoleCard({ packet, players }: Props) {
  const showReveal = useAppStore((s) => s.ui.showRoleReveal);
  const setShowReveal = useAppStore((s) => s.setShowRoleReveal);

  // Auto-collapse the big reveal after some time, but keep "Show role" toggle.
  useEffect(() => {
    if (!showReveal) return;
    const t = setTimeout(() => setShowReveal(false), 8000);
    return () => clearTimeout(t);
  }, [showReveal, setShowReveal]);

  const label = ROLE_LABELS[packet.role];
  const tagline = ROLE_TAGLINES[packet.role];
  const sideColor =
    packet.side === Side.GOOD
      ? 'bg-blue-900/60 border-blue-600'
      : 'bg-red-900/60 border-red-600';

  const knownNames = packet.knownPlayers
    .map((k) => {
      const p = players.find((pl) => pl.id === k.playerId);
      return p ? `${p.displayName} (${k.hint})` : null;
    })
    .filter((s): s is string => s !== null);

  if (!showReveal) {
    return (
      <button
        type="button"
        onClick={() => setShowReveal(true)}
        className="card hover:border-blue-500 transition w-full text-left"
      >
        <div className="text-xs uppercase tracking-wide text-slate-500">Your role</div>
        <div className="font-medium">Tap to reveal</div>
      </button>
    );
  }

  return (
    <div className={`card border-2 ${sideColor}`}>
      <div className="flex items-baseline justify-between">
        <div>
          <div className="text-xs uppercase tracking-wide text-slate-300">
            You are
          </div>
          <h3 className="text-2xl font-bold">{label}</h3>
        </div>
        <button
          className="text-xs text-slate-300 hover:text-white"
          onClick={() => setShowReveal(false)}
        >
          Hide
        </button>
      </div>
      <p className="text-sm text-slate-300 mt-2">{tagline}</p>
      {knownNames.length > 0 ? (
        <div className="mt-3">
          <div className="text-xs uppercase tracking-wide text-slate-400">
            Visible to you
          </div>
          <ul className="text-sm mt-1 space-y-0.5">
            {knownNames.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
