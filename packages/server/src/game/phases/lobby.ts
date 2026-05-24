import {
  MAX_PLAYERS,
  MIN_PLAYERS,
  Phase,
  failsRequired,
  teamSizeFor,
  validateRoleConfig,
  type MissionState,
  type PublicPlayer,
} from '@avalon/shared';

import type { Action, DomainEvent } from '../actions.js';
import { ERROR_CODES, GameError } from '../errors.js';
import { createRng } from '../rng.js';
import type { InternalGameState } from '../state.js';
import { assignRoles } from '../roles/assign.js';

/**
 * The LOBBY phase only accepts START_GAME. Returns a fresh InternalGameState
 * positioned at TEAM_PROPOSAL of mission 1, proposal round 1.
 */
export function startGame(action: Extract<Action, { type: 'START_GAME' }>): {
  state: InternalGameState;
  events: DomainEvent[];
} {
  const { config, rngSeed, seating } = action;

  if (seating.length < MIN_PLAYERS || seating.length > MAX_PLAYERS) {
    throw new GameError(
      ERROR_CODES.INVALID_INPUT,
      `Need ${MIN_PLAYERS}-${MAX_PLAYERS} players to start; got ${seating.length}.`
    );
  }

  const validation = validateRoleConfig(seating.length, config.selectedRoles);
  if (!validation.ok) {
    throw new GameError(
      ERROR_CODES.INVALID_ROLE_CONFIG,
      validation.errors.join(' ')
    );
  }

  const rng = createRng(rngSeed);

  const players: PublicPlayer[] = seating.map((s, idx) => ({
    id: s.playerId,
    displayName: s.displayName,
    seatIndex: idx,
    isConnected: true,
    isHost: s.isHost,
  }));

  const assignments = assignRoles(
    seating.map((s) => ({ playerId: s.playerId })),
    config,
    rng
  );

  const playerCount = players.length;

  const missions: MissionState[] = [];
  for (let n = 1; n <= 5; n++) {
    missions.push({
      missionNumber: n,
      requiredTeamSize: teamSizeFor(playerCount, n),
      requiredFailsToFail: failsRequired(playerCount, n),
      proposals: [],
      result: null,
      successCount: null,
      failCount: null,
    });
  }

  const firstLeaderSeat = Math.floor(rng.next() * playerCount);

  const state: InternalGameState = {
    phase: Phase.TEAM_PROPOSAL,
    rngSeed,
    config,
    players,
    assignments,
    currentLeaderSeat: firstLeaderSeat,
    currentMission: 1,
    missions,
    pendingTeam: null,
    pendingVotes: {},
    pendingMissionCards: {},
  };

  const firstLeader = players[firstLeaderSeat];
  if (!firstLeader) throw new Error('First leader missing');

  const m1 = missions[0];
  if (!m1) throw new Error('Mission 1 missing');

  m1.proposals.push({
    roundNumber: 1,
    leaderId: firstLeader.id,
    team: null,
    votes: null,
    outcome: null,
  });

  const events: DomainEvent[] = [
    { type: 'PHASE_CHANGED', phase: Phase.TEAM_PROPOSAL },
    {
      type: 'PROPOSAL_OPENED',
      missionNumber: 1,
      proposalRound: 1,
      leaderId: firstLeader.id,
      requiredTeamSize: m1.requiredTeamSize,
    },
  ];

  return { state, events };
}
