import type { Role, Side, KnownPlayer } from './roles.js';

export enum Phase {
  LOBBY = 'LOBBY',
  ROLE_REVEAL = 'ROLE_REVEAL',
  TEAM_PROPOSAL = 'TEAM_PROPOSAL',
  TEAM_VOTE = 'TEAM_VOTE',
  MISSION = 'MISSION',
  MISSION_REVEAL = 'MISSION_REVEAL',
  ASSASSIN = 'ASSASSIN',
  GAME_OVER = 'GAME_OVER',
}

export type Vote = 'APPROVE' | 'REJECT';
export type MissionCard = 'SUCCESS' | 'FAIL';
export type MissionResult = 'SUCCESS' | 'FAIL';
export type ProposalOutcome = 'APPROVED' | 'REJECTED';

export type EndReason =
  | 'THREE_MISSIONS_GOOD'
  | 'THREE_MISSIONS_EVIL'
  | 'FIVE_REJECTIONS'
  | 'ASSASSIN_HIT'
  | 'ASSASSIN_MISS';

export enum RoomStatus {
  LOBBY = 'LOBBY',
  IN_GAME = 'IN_GAME',
  COMPLETED = 'COMPLETED',
  ABANDONED = 'ABANDONED',
}

export interface PublicPlayer {
  id: string;
  displayName: string;
  seatIndex: number;
  isConnected: boolean;
  isHost: boolean;
}

export interface RoomConfig {
  selectedRoles: Role[];
  /** When true, each player's APPROVE/REJECT is visible during the team vote phase. */
  publicMissionVotes: boolean;
}

export interface PublicRoomState {
  code: string;
  hostId: string;
  status: RoomStatus;
  config: RoomConfig;
  members: PublicPlayer[];
}

export interface ProposalRound {
  roundNumber: number;
  leaderId: string;
  team: string[] | null;
  votes: Record<string, Vote> | null;
  outcome: ProposalOutcome | null;
}

export interface MissionState {
  missionNumber: number;
  requiredTeamSize: number;
  requiredFailsToFail: number;
  proposals: ProposalRound[];
  result: MissionResult | null;
  successCount: number | null;
  failCount: number | null;
}

export interface PublicGameState {
  phase: Phase;
  players: PublicPlayer[];
  currentLeaderId: string;
  currentMission: number;
  missions: MissionState[];
  voteTrack: number;
  /** Mirrors room config; votes on the active proposal are public when true. */
  publicMissionVotes: boolean;
  pendingTeam: string[] | null;
  votersWhoSubmitted: string[];
  missionPlayersWhoSubmitted: string[];
  winner?: Side;
  endReason?: EndReason;
  fullReveal?: { playerId: string; role: Role }[];
  assassinId?: string;
  merlinTargetCandidates?: string[];
}

export interface PrivateRolePacket {
  role: Role;
  side: Side;
  knownPlayers: KnownPlayer[];
}

export interface VoteTallyPayload {
  missionNumber: number;
  proposalRound: number;
  perPlayerVote: Record<string, Vote>;
  approveCount: number;
  rejectCount: number;
  outcome: ProposalOutcome;
}

export interface MissionResultPayload {
  missionNumber: number;
  successCount: number;
  failCount: number;
  result: MissionResult;
}

export interface GameEndedPayload {
  winner: Side;
  reason: EndReason;
  fullReveal: { playerId: string; role: Role }[];
}
