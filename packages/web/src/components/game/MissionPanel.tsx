import { Side, type MissionCard, type PrivateRolePacket, type PublicGameState } from '@avalon/shared';
import { useAppStore } from '../../stores/store.js';
import { useEmit } from '../../socket/hooks.js';

interface Props {
  game: PublicGameState;
  myPlayerId?: string;
  myRole?: PrivateRolePacket;
}

export default function MissionPanel({ game, myPlayerId, myRole }: Props) {
  const pendingCard = useAppStore((s) => s.ui.pendingCard);
  const setPendingCard = useAppStore((s) => s.setPendingCard);
  const pushToast = useAppStore((s) => s.pushToast);
  const emit = useEmit();

  const mission = game.missions[game.currentMission - 1];
  const proposal = mission?.proposals[mission.proposals.length - 1];
  const team = proposal?.team ?? [];
  const isOnTeam = !!myPlayerId && team.includes(myPlayerId);
  const alreadySubmitted = !!myPlayerId && game.missionPlayersWhoSubmitted.includes(myPlayerId);
  const isEvil = myRole?.side === Side.EVIL;

  const submit = async (card: MissionCard) => {
    if (alreadySubmitted) return;
    setPendingCard(card);
    try {
      await emit('mission:submit_action', { card });
    } catch (err) {
      pushToast('error', (err as { message?: string }).message ?? 'Could not submit');
      setPendingCard(undefined);
    }
  };

  if (!isOnTeam) {
    return (
      <div className="card">
        <div className="text-xs uppercase tracking-wide text-slate-400">
          Mission {game.currentMission}
        </div>
        <p className="text-slate-300">
          Team is on the mission. Waiting for {team.length - game.missionPlayersWhoSubmitted.length} card
          {team.length - game.missionPlayersWhoSubmitted.length === 1 ? '' : 's'}.
        </p>
      </div>
    );
  }

  return (
    <div className="card space-y-3">
      <div>
        <div className="text-xs uppercase tracking-wide text-slate-400">
          Your mission card
        </div>
        <p className="text-sm text-slate-300">
          {isEvil
            ? 'You may play SUCCESS or FAIL.'
            : 'Loyal Servants may only play SUCCESS.'}
        </p>
      </div>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-slate-400">
          {game.missionPlayersWhoSubmitted.length} / {team.length} cards in
        </p>
        <div className="flex gap-2">
          <button
            className="btn-good"
            disabled={alreadySubmitted || pendingCard !== undefined}
            onClick={() => submit('SUCCESS')}
          >
            Success
          </button>
          <button
            className="btn-evil"
            disabled={!isEvil || alreadySubmitted || pendingCard !== undefined}
            onClick={() => submit('FAIL')}
            title={isEvil ? '' : 'Only evil players can play FAIL.'}
          >
            Fail
          </button>
        </div>
      </div>
      {alreadySubmitted ? (
        <p className="text-xs text-slate-400">Card sealed. Awaiting the rest of the team.</p>
      ) : null}
    </div>
  );
}
