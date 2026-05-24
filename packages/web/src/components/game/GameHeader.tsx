import {
  MAX_PROPOSAL_ROUNDS,
  TOTAL_MISSIONS,
  type PublicGameState,
} from '@avalon/shared';

interface Props {
  game: PublicGameState;
}

export default function GameHeader({ game }: Props) {
  const leader = game.players.find((p) => p.id === game.currentLeaderId);
  return (
    <header className="card flex items-center justify-between">
      <div>
        <div className="text-xs uppercase tracking-wide text-slate-400">Mission</div>
        <div className="flex items-center gap-1.5 mt-1">
          {Array.from({ length: TOTAL_MISSIONS }, (_, i) => {
            const m = game.missions[i];
            const isCurrent = i + 1 === game.currentMission;
            const cls = m?.result === 'SUCCESS'
              ? 'bg-blue-500'
              : m?.result === 'FAIL'
              ? 'bg-red-500'
              : isCurrent
              ? 'bg-amber-400'
              : 'bg-slate-700';
            return (
              <span
                key={i}
                className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${cls}`}
              >
                {i + 1}
              </span>
            );
          })}
        </div>
      </div>
      <div className="text-right">
        <div className="text-xs uppercase tracking-wide text-slate-400">
          Leader
        </div>
        <div className="font-medium">{leader?.displayName ?? '\u2014'}</div>
        <div className="text-xs text-slate-400 mt-0.5">
          Vote track: {game.voteTrack} / {MAX_PROPOSAL_ROUNDS}
        </div>
      </div>
    </header>
  );
}
