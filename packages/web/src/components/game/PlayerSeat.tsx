import type { PublicPlayer, Vote } from '@avalon/shared';

interface Props {
  player: PublicPlayer;
  isLeader: boolean;
  isMe: boolean;
  isOnTeam: boolean;
  isSelected: boolean;
  hasSubmitted: boolean;
  publicVote?: Vote;
  onClick?: () => void;
  knownTag?: string;
  knownTone?: 'evil' | 'merlin' | 'team' | undefined;
  selectable: boolean;
}

export default function PlayerSeat({
  player,
  isLeader,
  isMe,
  isOnTeam,
  isSelected,
  hasSubmitted,
  publicVote,
  onClick,
  knownTag,
  knownTone,
  selectable,
}: Props) {
  const ring =
    isSelected
      ? 'ring-2 ring-amber-400'
      : isOnTeam
      ? 'ring-2 ring-blue-400'
      : 'ring-1 ring-slate-700';

  const knownClass =
    knownTone === 'evil'
      ? 'bg-red-900/40 border-red-700'
      : knownTone === 'merlin'
      ? 'bg-purple-900/40 border-purple-600'
      : knownTone === 'team'
      ? 'bg-red-900/30 border-red-600'
      : 'bg-slate-800 border-slate-700';

  return (
    <button
      type="button"
      onClick={selectable ? onClick : undefined}
      disabled={!selectable}
      className={`relative px-3 py-2 rounded-lg border ${knownClass} ${ring} text-left min-w-[8rem] transition ${
        selectable ? 'hover:border-amber-400 cursor-pointer' : 'cursor-default'
      }`}
    >
      <div className="flex items-center gap-2">
        <span
          className={`w-2 h-2 rounded-full ${
            player.isConnected ? 'bg-emerald-500' : 'bg-slate-500'
          }`}
        />
        <span className="font-medium">
          {player.displayName}
          {isMe ? <span className="text-slate-500 text-xs ml-1">(you)</span> : null}
        </span>
      </div>
      <div className="flex flex-wrap gap-1 mt-1 text-[10px]">
        {isLeader ? (
          <span className="px-1.5 py-0.5 rounded bg-amber-500 text-slate-900 font-semibold">
            LEADER
          </span>
        ) : null}
        {isOnTeam ? (
          <span className="px-1.5 py-0.5 rounded bg-blue-500 text-white font-semibold">
            ON TEAM
          </span>
        ) : null}
        {publicVote ? (
          <span
            className={`px-1.5 py-0.5 rounded font-semibold ${
              publicVote === 'APPROVE'
                ? 'bg-emerald-600 text-white'
                : 'bg-red-600 text-white'
            }`}
          >
            {publicVote === 'APPROVE' ? 'APPROVE' : 'REJECT'}
          </span>
        ) : hasSubmitted ? (
          <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white font-semibold">
            DONE
          </span>
        ) : null}
        {knownTag ? (
          <span className="px-1.5 py-0.5 rounded bg-slate-700 text-slate-200">
            {knownTag}
          </span>
        ) : null}
      </div>
    </button>
  );
}
