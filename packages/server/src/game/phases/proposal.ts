import { Phase } from '@avalon/shared';
import type { Action, DomainEvent } from '../actions.js';
import { ERROR_CODES, GameError } from '../errors.js';
import type { InternalGameState } from '../state.js';

function currentMission(state: InternalGameState) {
  const m = state.missions[state.currentMission - 1];
  if (!m) throw new GameError(ERROR_CODES.INTERNAL_ERROR, 'Invalid mission index');
  return m;
}

function currentLeaderId(state: InternalGameState): string {
  const seat = state.players[state.currentLeaderSeat];
  if (!seat) throw new GameError(ERROR_CODES.INTERNAL_ERROR, 'Invalid leader seat');
  return seat.id;
}

export function submitTeam(
  state: InternalGameState,
  action: Extract<Action, { type: 'SUBMIT_TEAM' }>
): { state: InternalGameState; events: DomainEvent[] } {
  if (state.phase !== Phase.TEAM_PROPOSAL) {
    throw new GameError(ERROR_CODES.INVALID_PHASE, 'Not in TEAM_PROPOSAL phase.');
  }
  const leaderId = currentLeaderId(state);
  if (action.playerId !== leaderId) {
    throw new GameError(ERROR_CODES.NOT_LEADER, 'Only the leader can propose a team.');
  }

  const mission = currentMission(state);
  const team = action.team;

  if (team.length !== mission.requiredTeamSize) {
    throw new GameError(
      ERROR_CODES.INVALID_TEAM,
      `Mission ${mission.missionNumber} requires a team of ${mission.requiredTeamSize}.`
    );
  }

  const seen = new Set<string>();
  const validIds = new Set(state.players.map((p) => p.id));
  for (const id of team) {
    if (!validIds.has(id)) {
      throw new GameError(ERROR_CODES.INVALID_TEAM, `Unknown player ${id}.`);
    }
    if (seen.has(id)) {
      throw new GameError(ERROR_CODES.INVALID_TEAM, 'Duplicate player in team.');
    }
    seen.add(id);
  }

  const proposal = mission.proposals[mission.proposals.length - 1];
  if (!proposal || proposal.team !== null) {
    throw new GameError(ERROR_CODES.INTERNAL_ERROR, 'No active proposal.');
  }

  const next: InternalGameState = {
    ...state,
    phase: Phase.TEAM_VOTE,
    pendingTeam: [...team],
    missions: state.missions.map((m, idx) => {
      if (idx !== state.currentMission - 1) return m;
      return {
        ...m,
        proposals: m.proposals.map((p, pIdx) =>
          pIdx === m.proposals.length - 1 ? { ...p, team: [...team] } : p
        ),
      };
    }),
    pendingVotes: {},
  };

  const events: DomainEvent[] = [
    {
      type: 'TEAM_PROPOSED',
      missionNumber: mission.missionNumber,
      proposalRound: proposal.roundNumber,
      team: [...team],
    },
    { type: 'PHASE_CHANGED', phase: Phase.TEAM_VOTE },
  ];

  return { state: next, events };
}
