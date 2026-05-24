import type { PublicGameState } from '@avalon/shared';
import { useAppStore } from '../../stores/store.js';
import { useEmit } from '../../socket/hooks.js';

interface Props {
  game: PublicGameState;
  myPlayerId?: string;
}

export default function ProposalControls({ game, myPlayerId }: Props) {
  const selected = useAppStore((s) => s.ui.selectedTeam);
  const clearSelected = useAppStore((s) => s.clearSelectedTeam);
  const pushToast = useAppStore((s) => s.pushToast);
  const emit = useEmit();

  const isLeader = myPlayerId === game.currentLeaderId;
  const mission = game.missions[game.currentMission - 1];
  const required = mission?.requiredTeamSize ?? 0;

  const submit = async () => {
    try {
      await emit('proposal:submit_team', { playerIds: selected });
      clearSelected();
    } catch (err) {
      pushToast('error', (err as { message?: string }).message ?? 'Could not submit team');
    }
  };

  if (!isLeader) {
    const leader = game.players.find((p) => p.id === game.currentLeaderId);
    return (
      <div className="card">
        <p className="text-slate-300">
          Waiting for <span className="font-semibold">{leader?.displayName}</span> to
          propose a team of {required}.
        </p>
      </div>
    );
  }

  return (
    <div className="card flex items-center justify-between gap-4">
      <p className="text-slate-300 text-sm">
        Pick {required} players for mission {game.currentMission}. Selected:{' '}
        <span className="font-semibold">
          {selected.length} / {required}
        </span>
      </p>
      <div className="flex gap-2">
        <button
          className="btn-secondary"
          onClick={clearSelected}
          disabled={selected.length === 0}
        >
          Clear
        </button>
        <button
          className="btn-primary"
          disabled={selected.length !== required}
          onClick={submit}
        >
          Propose
        </button>
      </div>
    </div>
  );
}
