import {
  MISSIONS_TO_WIN,
  Phase,
  Side,
  SIDE_OF_ROLE,
  TOTAL_MISSIONS,
  failsRequired,
  type MissionResult,
} from '@avalon/shared';

import type { Action, DomainEvent } from '../actions.js';
import { ERROR_CODES, GameError } from '../errors.js';
import { countMissionsByResult, findAssassinId, isAssassinInPlay, isMerlinInPlay } from '../rules.js';
import type { InternalGameState } from '../state.js';

function currentMission(state: InternalGameState) {
  const m = state.missions[state.currentMission - 1];
  if (!m) throw new GameError(ERROR_CODES.INTERNAL_ERROR, 'Invalid mission index');
  return m;
}

export function submitMissionCard(
  state: InternalGameState,
  action: Extract<Action, { type: 'SUBMIT_MISSION_CARD' }>
): { state: InternalGameState; events: DomainEvent[] } {
  if (state.phase !== Phase.MISSION) {
    throw new GameError(ERROR_CODES.INVALID_PHASE, 'Not in MISSION phase.');
  }

  const mission = currentMission(state);
  const proposal = mission.proposals[mission.proposals.length - 1];
  if (!proposal || !proposal.team) {
    throw new GameError(ERROR_CODES.INTERNAL_ERROR, 'No active mission team.');
  }

  if (!proposal.team.includes(action.playerId)) {
    throw new GameError(
      ERROR_CODES.UNAUTHORIZED,
      'Only team members can submit mission cards.'
    );
  }
  if (action.playerId in state.pendingMissionCards) {
    throw new GameError(
      ERROR_CODES.ALREADY_SUBMITTED,
      'You already submitted a mission card.'
    );
  }
  if (action.card !== 'SUCCESS' && action.card !== 'FAIL') {
    throw new GameError(ERROR_CODES.INVALID_CARD, 'Card must be SUCCESS or FAIL.');
  }

  const role = state.assignments[action.playerId];
  if (!role) {
    throw new GameError(ERROR_CODES.INTERNAL_ERROR, 'Missing role assignment.');
  }
  if (action.card === 'FAIL' && SIDE_OF_ROLE[role] === Side.GOOD) {
    throw new GameError(
      ERROR_CODES.INVALID_CARD,
      'Good players may only play SUCCESS.'
    );
  }

  const next: InternalGameState = {
    ...state,
    pendingMissionCards: {
      ...state.pendingMissionCards,
      [action.playerId]: action.card,
    },
  };

  const allIn =
    Object.keys(next.pendingMissionCards).length === proposal.team.length;
  if (!allIn) {
    return { state: next, events: [] };
  }

  return revealAndAdvance(next);
}

function revealAndAdvance(state: InternalGameState): {
  state: InternalGameState;
  events: DomainEvent[];
} {
  const mission = currentMission(state);

  let success = 0;
  let fail = 0;
  for (const card of Object.values(state.pendingMissionCards)) {
    if (card === 'SUCCESS') success++;
    else fail++;
  }
  const failsToFail = failsRequired(state.players.length, mission.missionNumber);
  const result: MissionResult = fail >= failsToFail ? 'FAIL' : 'SUCCESS';

  const updatedMission = {
    ...mission,
    successCount: success,
    failCount: fail,
    result,
  };

  const intermediate: InternalGameState = {
    ...state,
    phase: Phase.MISSION_REVEAL,
    pendingMissionCards: {},
    pendingTeam: null,
    missions: state.missions.map((m, idx) =>
      idx === state.currentMission - 1 ? updatedMission : m
    ),
  };

  const events: DomainEvent[] = [
    {
      type: 'MISSION_RESULT',
      missionNumber: mission.missionNumber,
      successCount: success,
      failCount: fail,
      result,
    },
    { type: 'PHASE_CHANGED', phase: Phase.MISSION_REVEAL },
  ];

  // Decide what comes next: assassin / good win / evil win / next mission.
  const tally = countMissionsByResult(intermediate);

  if (tally.fail >= MISSIONS_TO_WIN) {
    const next: InternalGameState = {
      ...intermediate,
      phase: Phase.GAME_OVER,
      winner: Side.EVIL,
      endReason: 'THREE_MISSIONS_EVIL',
    };
    events.push({ type: 'PHASE_CHANGED', phase: Phase.GAME_OVER });
    events.push({ type: 'GAME_ENDED', winner: 'EVIL', reason: 'THREE_MISSIONS_EVIL' });
    return { state: next, events };
  }

  if (tally.success >= MISSIONS_TO_WIN) {
    if (isAssassinInPlay(intermediate) && isMerlinInPlay(intermediate)) {
      const assassinId = findAssassinId(intermediate);
      if (!assassinId) {
        throw new GameError(ERROR_CODES.INTERNAL_ERROR, 'Assassin missing');
      }
      const next: InternalGameState = {
        ...intermediate,
        phase: Phase.ASSASSIN,
        assassinId,
      };
      const merlinCandidates = Object.entries(next.assignments)
        .filter(([, r]) => SIDE_OF_ROLE[r] === Side.GOOD)
        .map(([pid]) => pid);
      events.push({ type: 'PHASE_CHANGED', phase: Phase.ASSASSIN });
      events.push({
        type: 'ASSASSIN_OPENED',
        assassinId,
        merlinCandidates,
      });
      return { state: next, events };
    }
    const next: InternalGameState = {
      ...intermediate,
      phase: Phase.GAME_OVER,
      winner: Side.GOOD,
      endReason: 'THREE_MISSIONS_GOOD',
    };
    events.push({ type: 'PHASE_CHANGED', phase: Phase.GAME_OVER });
    events.push({ type: 'GAME_ENDED', winner: 'GOOD', reason: 'THREE_MISSIONS_GOOD' });
    return { state: next, events };
  }

  // Advance to the next mission.
  const nextMissionNum = state.currentMission + 1;
  if (nextMissionNum > TOTAL_MISSIONS) {
    throw new GameError(
      ERROR_CODES.INTERNAL_ERROR,
      'Ran past the last mission with no winner — invariant violated.'
    );
  }

  const newLeaderSeat = (state.currentLeaderSeat + 1) % state.players.length;
  const newLeaderId = state.players[newLeaderSeat]?.id;
  if (!newLeaderId) throw new GameError(ERROR_CODES.INTERNAL_ERROR, 'No next leader');

  const next: InternalGameState = {
    ...intermediate,
    phase: Phase.TEAM_PROPOSAL,
    currentMission: nextMissionNum,
    currentLeaderSeat: newLeaderSeat,
    pendingVotes: {},
    pendingMissionCards: {},
    pendingTeam: null,
    missions: intermediate.missions.map((m, idx) => {
      if (idx !== nextMissionNum - 1) return m;
      return {
        ...m,
        proposals: [
          {
            roundNumber: 1,
            leaderId: newLeaderId,
            team: null,
            votes: null,
            outcome: null,
          },
        ],
      };
    }),
  };

  const newMission = next.missions[nextMissionNum - 1];
  if (!newMission) throw new GameError(ERROR_CODES.INTERNAL_ERROR, 'Mission missing');

  events.push({ type: 'PHASE_CHANGED', phase: Phase.TEAM_PROPOSAL });
  events.push({
    type: 'PROPOSAL_OPENED',
    missionNumber: nextMissionNum,
    proposalRound: 1,
    leaderId: newLeaderId,
    requiredTeamSize: newMission.requiredTeamSize,
  });
  return { state: next, events };
}
