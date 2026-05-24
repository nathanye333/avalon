import type { MissionCard, RoomConfig, Vote } from '@avalon/shared';

export type Action =
  | {
      type: 'START_GAME';
      config: RoomConfig;
      rngSeed: string;
      seating: { playerId: string; displayName: string; isHost: boolean }[];
    }
  | { type: 'SUBMIT_TEAM'; playerId: string; team: string[] }
  | { type: 'CAST_VOTE'; playerId: string; vote: Vote }
  | { type: 'SUBMIT_MISSION_CARD'; playerId: string; card: MissionCard }
  | { type: 'GUESS_MERLIN'; playerId: string; targetId: string }
  | { type: 'PLAYER_DISCONNECT'; playerId: string }
  | { type: 'PLAYER_RECONNECT'; playerId: string };

export type ActionType = Action['type'];

/** Domain events emitted by transitions, used for socket fan-out. */
export type DomainEvent =
  | { type: 'PHASE_CHANGED'; phase: string }
  | { type: 'PROPOSAL_OPENED'; missionNumber: number; proposalRound: number; leaderId: string; requiredTeamSize: number }
  | { type: 'TEAM_PROPOSED'; missionNumber: number; proposalRound: number; team: string[] }
  | { type: 'VOTE_TALLIED'; missionNumber: number; proposalRound: number; perPlayerVote: Record<string, Vote>; outcome: 'APPROVED' | 'REJECTED' }
  | { type: 'MISSION_RESULT'; missionNumber: number; successCount: number; failCount: number; result: 'SUCCESS' | 'FAIL' }
  | { type: 'ASSASSIN_OPENED'; assassinId: string; merlinCandidates: string[] }
  | { type: 'GAME_ENDED'; winner: 'GOOD' | 'EVIL'; reason: string }
  | { type: 'PLAYER_CONNECTIVITY'; playerId: string; isConnected: boolean };
