import {
  Phase,
  Side,
  SIDE_OF_ROLE,
  computeKnowledge,
  type MissionState,
  type PrivateRolePacket,
  type ProposalRound,
  type PublicGameState,
  type Role,
} from '@avalon/shared';

import { fullReveal } from './engine.js';
import { findAssassinId } from './rules.js';
import type { InternalGameState } from './state.js';

/**
 * Projects the internal engine state into the public view broadcast to all
 * players in the room.
 *
 * Crucially, this strips:
 *   - role assignments
 *   - in-flight votes (until tally)
 *   - in-flight mission cards
 * Only counts that are already revealed by the game's own rules are exposed.
 *
 * After the game ends, a full role reveal is included so clients can show
 * the post-game summary.
 */
export function publicView(state: InternalGameState): PublicGameState {
  const currentLeader = state.players[state.currentLeaderSeat];
  if (!currentLeader) throw new Error('Invalid leader seat');

  const missions: MissionState[] = state.missions.map((m) => ({
    missionNumber: m.missionNumber,
    requiredTeamSize: m.requiredTeamSize,
    requiredFailsToFail: m.requiredFailsToFail,
    proposals: m.proposals.map(stripActiveProposal),
    result: m.result,
    successCount: m.successCount,
    failCount: m.failCount,
  }));

  const currentMission = state.missions[state.currentMission - 1];
  const currentProposal = currentMission?.proposals[currentMission.proposals.length - 1];

  const voteTrack = currentProposal?.roundNumber ?? 1;

  const votersWhoSubmitted = Object.keys(state.pendingVotes);
  const missionPlayersWhoSubmitted = Object.keys(state.pendingMissionCards);

  const view: PublicGameState = {
    phase: state.phase,
    players: state.players,
    currentLeaderId: currentLeader.id,
    currentMission: state.currentMission,
    missions,
    voteTrack,
    pendingTeam: state.pendingTeam,
    votersWhoSubmitted,
    missionPlayersWhoSubmitted,
  };

  if (state.winner !== undefined) view.winner = state.winner;
  if (state.endReason !== undefined) view.endReason = state.endReason;

  if (state.phase === Phase.ASSASSIN || state.phase === Phase.GAME_OVER) {
    if (state.phase === Phase.ASSASSIN) {
      const aid = state.assassinId ?? findAssassinId(state);
      if (aid) view.assassinId = aid;
      view.merlinTargetCandidates = goodPlayerIds(state.assignments);
    }
    if (state.phase === Phase.GAME_OVER) {
      view.fullReveal = fullReveal(state);
    }
  }

  return view;
}

/**
 * Strips ungrounded fields (votes, team) from the currently-open proposal.
 * Past proposals (with outcome set) are returned as-is — their votes and team
 * are public after the tally.
 */
function stripActiveProposal(p: ProposalRound): ProposalRound {
  if (p.outcome !== null) return p;
  return {
    roundNumber: p.roundNumber,
    leaderId: p.leaderId,
    team: p.team,
    votes: null,
    outcome: null,
  };
}

function goodPlayerIds(assignments: Record<string, Role>): string[] {
  return Object.entries(assignments)
    .filter(([, r]) => SIDE_OF_ROLE[r] === Side.GOOD)
    .map(([pid]) => pid);
}

/**
 * Builds the role-info packet that is sent privately to a single player.
 */
export function rolePacketFor(
  state: InternalGameState,
  viewerPlayerId: string
): PrivateRolePacket {
  const role = state.assignments[viewerPlayerId];
  if (!role) {
    throw new Error(`Player ${viewerPlayerId} has no role assignment.`);
  }
  const assignmentsMap = new Map<string, Role>(Object.entries(state.assignments));
  return {
    role,
    side: SIDE_OF_ROLE[role],
    knownPlayers: computeKnowledge(assignmentsMap, viewerPlayerId),
  };
}
