import { Phase, type PrivateRolePacket, type PublicGameState, type Vote } from '@avalon/shared';
import { useAppStore } from '../../stores/store.js';
import PlayerSeat from './PlayerSeat.js';

interface Props {
  game: PublicGameState;
  myPlayerId?: string;
  myRole?: PrivateRolePacket;
}

export default function SeatingCircle({ game, myPlayerId, myRole }: Props) {
  const selectedTeam = useAppStore((s) => s.ui.selectedTeam);
  const toggle = useAppStore((s) => s.toggleSelectedTeam);

  const isLeader = myPlayerId === game.currentLeaderId;
  const isProposing = game.phase === Phase.TEAM_PROPOSAL && isLeader;

  const currentMission = game.missions[game.currentMission - 1];
  const activeProposal = currentMission?.proposals[currentMission.proposals.length - 1];
  const team = game.pendingTeam ?? activeProposal?.team ?? [];

  const knownById = new Map(
    (myRole?.knownPlayers ?? []).map((k) => [k.playerId, k.hint])
  );

  const submittedSet = new Set(
    game.phase === Phase.TEAM_VOTE
      ? game.votersWhoSubmitted
      : game.phase === Phase.MISSION
      ? game.missionPlayersWhoSubmitted
      : []
  );

  const publicVotesByPlayer: Record<string, Vote> | undefined =
    game.phase === Phase.TEAM_VOTE && game.publicMissionVotes && activeProposal?.votes
      ? activeProposal.votes
      : undefined;

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
      {game.players.map((p) => {
        const known = knownById.get(p.id);
        let knownTag: string | undefined;
        let knownTone: 'evil' | 'merlin' | 'team' | undefined;
        if (known === 'EVIL') {
          knownTag = 'EVIL';
          knownTone = 'evil';
        } else if (known === 'MERLIN_OR_MORGANA') {
          knownTag = 'MERLIN?';
          knownTone = 'merlin';
        } else if (known === 'TEAMMATE') {
          knownTag = 'EVIL';
          knownTone = 'team';
        }
        return (
          <PlayerSeat
            key={p.id}
            player={p}
            isLeader={p.id === game.currentLeaderId}
            isMe={p.id === myPlayerId}
            isOnTeam={team.includes(p.id)}
            isSelected={selectedTeam.includes(p.id)}
            hasSubmitted={submittedSet.has(p.id)}
            publicVote={publicVotesByPlayer?.[p.id]}
            onClick={isProposing ? () => toggle(p.id) : undefined}
            selectable={isProposing}
            knownTag={knownTag}
            knownTone={knownTone}
          />
        );
      })}
    </div>
  );
}
