import type { PublicGameState, Vote } from '@avalon/shared';
import { useAppStore } from '../../stores/store.js';
import { useEmit } from '../../socket/hooks.js';

interface Props {
  game: PublicGameState;
  myPlayerId?: string;
}

export default function VotePanel({ game, myPlayerId }: Props) {
  const pendingVote = useAppStore((s) => s.ui.pendingVote);
  const setPendingVote = useAppStore((s) => s.setPendingVote);
  const pushToast = useAppStore((s) => s.pushToast);
  const emit = useEmit();

  const team = game.pendingTeam ?? [];
  const teamNames = team
    .map((id) => game.players.find((p) => p.id === id)?.displayName)
    .filter(Boolean);
  const alreadyVoted = !!myPlayerId && game.votersWhoSubmitted.includes(myPlayerId);
  const total = game.players.length;

  const currentMission = game.missions[game.currentMission - 1];
  const activeProposal = currentMission?.proposals[currentMission.proposals.length - 1];
  const publicVotes =
    game.publicMissionVotes && activeProposal?.votes ? activeProposal.votes : null;

  const cast = async (vote: Vote) => {
    if (alreadyVoted) return;
    setPendingVote(vote);
    try {
      await emit('vote:cast', { vote });
    } catch (err) {
      pushToast('error', (err as { message?: string }).message ?? 'Could not vote');
      setPendingVote(undefined);
    }
  };

  return (
    <div className="card space-y-3">
      <div>
        <div className="text-xs uppercase tracking-wide text-slate-400">
          Proposed team
        </div>
        <div className="font-medium">
          {teamNames.length > 0 ? teamNames.join(', ') : '\u2014'}
        </div>
      </div>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-slate-400">
          {game.votersWhoSubmitted.length} / {total} voted
        </p>
        <div className="flex gap-2">
          <button
            className="btn-good"
            onClick={() => cast('APPROVE')}
            disabled={alreadyVoted || pendingVote !== undefined}
          >
            Approve
          </button>
          <button
            className="btn-evil"
            onClick={() => cast('REJECT')}
            disabled={alreadyVoted || pendingVote !== undefined}
          >
            Reject
          </button>
        </div>
      </div>
      {alreadyVoted ? (
        <p className="text-xs text-slate-400">
          Vote locked in. Waiting for the rest of the table.
        </p>
      ) : null}
      {publicVotes ? (
        <ul className="text-xs space-y-1 border-t border-slate-700 pt-2">
          {game.players.map((p) => {
            const vote = publicVotes[p.id];
            if (!vote) return null;
            return (
              <li key={p.id} className="flex justify-between text-slate-300">
                <span>{p.displayName}</span>
                <span className={vote === 'APPROVE' ? 'text-emerald-400' : 'text-red-400'}>
                  {vote === 'APPROVE' ? 'Approve' : 'Reject'}
                </span>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
