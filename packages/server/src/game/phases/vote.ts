import {
  MAX_PROPOSAL_ROUNDS,
  Phase,
  Side,
  type ProposalOutcome,
  type Vote,
} from '@avalon/shared';

import type { Action, DomainEvent } from '../actions.js';
import { ERROR_CODES, GameError } from '../errors.js';
import type { InternalGameState } from '../state.js';

function currentMission(state: InternalGameState) {
  const m = state.missions[state.currentMission - 1];
  if (!m) throw new GameError(ERROR_CODES.INTERNAL_ERROR, 'Invalid mission index');
  return m;
}

export function castVote(
  state: InternalGameState,
  action: Extract<Action, { type: 'CAST_VOTE' }>
): { state: InternalGameState; events: DomainEvent[] } {
  if (state.phase !== Phase.TEAM_VOTE) {
    throw new GameError(ERROR_CODES.INVALID_PHASE, 'Not in TEAM_VOTE phase.');
  }
  if (!state.players.some((p) => p.id === action.playerId)) {
    throw new GameError(ERROR_CODES.UNAUTHORIZED, 'Unknown player voting.');
  }
  if (action.vote !== 'APPROVE' && action.vote !== 'REJECT') {
    throw new GameError(ERROR_CODES.INVALID_VOTE, 'Vote must be APPROVE or REJECT.');
  }
  if (action.playerId in state.pendingVotes) {
    throw new GameError(ERROR_CODES.ALREADY_VOTED, 'You already voted on this proposal.');
  }

  const next: InternalGameState = {
    ...state,
    pendingVotes: { ...state.pendingVotes, [action.playerId]: action.vote },
  };

  const allIn = Object.keys(next.pendingVotes).length === state.players.length;
  if (!allIn) {
    return { state: next, events: [] };
  }

  return tallyAndAdvance(next);
}

/**
 * Once all votes are in, tally them, attach to the proposal, and advance:
 *   - APPROVED -> MISSION
 *   - REJECTED -> next proposal in same mission, or GAME_OVER (Evil) on 5th rejection
 */
function tallyAndAdvance(state: InternalGameState): {
  state: InternalGameState;
  events: DomainEvent[];
} {
  const mission = currentMission(state);
  const proposal = mission.proposals[mission.proposals.length - 1];
  if (!proposal) throw new GameError(ERROR_CODES.INTERNAL_ERROR, 'No proposal');

  const perPlayerVote: Record<string, Vote> = { ...state.pendingVotes };
  let approve = 0;
  let reject = 0;
  for (const v of Object.values(perPlayerVote)) {
    if (v === 'APPROVE') approve++;
    else reject++;
  }
  const outcome: ProposalOutcome = approve > reject ? 'APPROVED' : 'REJECTED';

  const updatedProposal = { ...proposal, votes: perPlayerVote, outcome };
  const updatedMission = {
    ...mission,
    proposals: mission.proposals.map((p, idx) =>
      idx === mission.proposals.length - 1 ? updatedProposal : p
    ),
  };

  const events: DomainEvent[] = [
    {
      type: 'VOTE_TALLIED',
      missionNumber: mission.missionNumber,
      proposalRound: proposal.roundNumber,
      perPlayerVote,
      outcome,
    },
  ];

  if (outcome === 'APPROVED') {
    const next: InternalGameState = {
      ...state,
      phase: Phase.MISSION,
      pendingVotes: {},
      pendingMissionCards: {},
      missions: state.missions.map((m, idx) =>
        idx === state.currentMission - 1 ? updatedMission : m
      ),
    };
    events.push({ type: 'PHASE_CHANGED', phase: Phase.MISSION });
    return { state: next, events };
  }

  // Rejected: advance leader; if this was the 5th rejected proposal of this
  // mission, evil wins immediately.
  if (proposal.roundNumber >= MAX_PROPOSAL_ROUNDS) {
    const next: InternalGameState = {
      ...state,
      phase: Phase.GAME_OVER,
      pendingVotes: {},
      pendingTeam: null,
      missions: state.missions.map((m, idx) =>
        idx === state.currentMission - 1 ? updatedMission : m
      ),
      winner: Side.EVIL,
      endReason: 'FIVE_REJECTIONS',
    };
    events.push({ type: 'PHASE_CHANGED', phase: Phase.GAME_OVER });
    events.push({ type: 'GAME_ENDED', winner: 'EVIL', reason: 'FIVE_REJECTIONS' });
    return { state: next, events };
  }

  // Open the next proposal round in the SAME mission.
  const newLeaderSeat = (state.currentLeaderSeat + 1) % state.players.length;
  const newLeaderId = state.players[newLeaderSeat]?.id;
  if (!newLeaderId) throw new GameError(ERROR_CODES.INTERNAL_ERROR, 'No next leader');

  const nextProposalRound = proposal.roundNumber + 1;
  const missionWithNextProposal = {
    ...updatedMission,
    proposals: [
      ...updatedMission.proposals,
      {
        roundNumber: nextProposalRound,
        leaderId: newLeaderId,
        team: null,
        votes: null,
        outcome: null,
      },
    ],
  };

  const next: InternalGameState = {
    ...state,
    phase: Phase.TEAM_PROPOSAL,
    currentLeaderSeat: newLeaderSeat,
    pendingTeam: null,
    pendingVotes: {},
    missions: state.missions.map((m, idx) =>
      idx === state.currentMission - 1 ? missionWithNextProposal : m
    ),
  };
  events.push({ type: 'PHASE_CHANGED', phase: Phase.TEAM_PROPOSAL });
  events.push({
    type: 'PROPOSAL_OPENED',
    missionNumber: mission.missionNumber,
    proposalRound: nextProposalRound,
    leaderId: newLeaderId,
    requiredTeamSize: mission.requiredTeamSize,
  });
  return { state: next, events };
}
