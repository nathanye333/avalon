import { Phase } from '@avalon/shared';
import { useAppStore } from '../../stores/store.js';
import { loadSession } from '../../lib/session.js';
import GameHeader from './GameHeader.js';
import SeatingCircle from './SeatingCircle.js';
import RoleCard from './RoleCard.js';
import ProposalControls from './ProposalControls.js';
import VotePanel from './VotePanel.js';
import MissionPanel from './MissionPanel.js';
import AssassinPanel from './AssassinPanel.js';
import GameOverPanel from './GameOverPanel.js';
import HistoryDrawer from './HistoryDrawer.js';

export default function GameView() {
  const game = useAppStore((s) => s.game);
  const myRole = useAppStore((s) => s.myRole);
  const tally = useAppStore((s) => s.ui.lastVoteTally);
  const missionResult = useAppStore((s) => s.ui.lastMissionResult);
  const session = loadSession();

  if (!game) {
    return (
      <div className="flex-1 flex items-center justify-center p-8">
        <div className="card text-slate-400">Loading game\u2026</div>
      </div>
    );
  }

  const myPlayerId = session?.playerId;

  return (
    <div className="flex-1 flex flex-col items-center p-4 sm:p-6">
      <div className="w-full max-w-5xl space-y-4">
        <GameHeader game={game} />

        <SeatingCircle game={game} myPlayerId={myPlayerId} myRole={myRole} />

        {myRole ? <RoleCard packet={myRole} players={game.players} /> : null}

        {game.phase === Phase.TEAM_PROPOSAL ? (
          <ProposalControls game={game} myPlayerId={myPlayerId} />
        ) : null}

        {game.phase === Phase.TEAM_VOTE ? (
          <VotePanel game={game} myPlayerId={myPlayerId} />
        ) : null}

        {game.phase === Phase.MISSION ? (
          <MissionPanel game={game} myPlayerId={myPlayerId} myRole={myRole} />
        ) : null}

        {game.phase === Phase.MISSION_REVEAL && missionResult ? (
          <div
            className={`card border-2 ${
              missionResult.result === 'SUCCESS'
                ? 'border-blue-500'
                : 'border-red-500'
            }`}
          >
            <div className="text-xs uppercase tracking-wide text-slate-400">
              Mission {missionResult.missionNumber} \u2014{' '}
              <span
                className={
                  missionResult.result === 'SUCCESS' ? 'text-blue-400' : 'text-red-400'
                }
              >
                {missionResult.result}
              </span>
            </div>
            <p className="text-slate-300">
              {missionResult.successCount} success card
              {missionResult.successCount === 1 ? '' : 's'}, {missionResult.failCount}{' '}
              fail card{missionResult.failCount === 1 ? '' : 's'}.
            </p>
          </div>
        ) : null}

        {tally && game.phase === Phase.TEAM_PROPOSAL && tally.outcome === 'REJECTED' ? (
          <div className="card border-l-4 border-red-500 text-sm text-slate-300">
            Last proposal was rejected ({tally.rejectCount} reject /{' '}
            {tally.approveCount} approve). Vote track now {game.voteTrack}.
          </div>
        ) : null}

        {game.phase === Phase.ASSASSIN ? (
          <AssassinPanel game={game} myPlayerId={myPlayerId} myRole={myRole} />
        ) : null}

        {game.phase === Phase.GAME_OVER ? <GameOverPanel game={game} /> : null}

        <HistoryDrawer game={game} />
      </div>
    </div>
  );
}
