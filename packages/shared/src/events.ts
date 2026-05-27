import type { Role } from './roles.js';
import type {
  GameEndedPayload,
  MissionCard,
  MissionResultPayload,
  Phase,
  PrivateRolePacket,
  PublicGameState,
  PublicRoomState,
  RoomConfig,
  Vote,
  VoteTallyPayload,
} from './types.js';

export interface RoomCreateInput {
  displayName: string;
  config?: RoomConfig;
}

export interface RoomJoinInput {
  code: string;
  displayName: string;
}

export interface RoomConfigureInput {
  selectedRoles: Role[];
  publicMissionVotes: boolean;
}

export interface ProposalSubmitInput {
  playerIds: string[];
}

export interface VoteCastInput {
  vote: Vote;
}

export interface MissionSubmitInput {
  card: MissionCard;
}

export interface AssassinGuessInput {
  targetPlayerId: string;
}

export interface SocketAuth {
  sessionToken?: string;
  playerId?: string;
}

export interface SessionInfo {
  playerId: string;
  sessionToken: string;
  displayName: string;
}

export type Ack<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: string; message: string } };

export type RoomCreateAck = Ack<{ code: string; session: SessionInfo }>;
export type RoomJoinAck = Ack<{ code: string; session: SessionInfo }>;
export type GenericAck = Ack<{}>;

export interface PhaseProposalPayload {
  leaderId: string;
  missionNumber: number;
  proposalRound: number;
  voteTrack: number;
  requiredTeamSize: number;
}

export interface PhaseVotePayload {
  leaderId: string;
  proposedTeam: string[];
  missionNumber: number;
  proposalRound: number;
}

export interface PhaseMissionPayload {
  teamMemberIds: string[];
  missionNumber: number;
}

export interface PhaseAssassinPayload {
  assassinId: string;
  merlinCandidates: string[];
}

export interface ErrorPayload {
  code: string;
  message: string;
}

export interface PlayerConnectivityPayload {
  playerId: string;
}

export interface ClientToServerEvents {
  'room:create': (
    input: RoomCreateInput,
    ack: (res: RoomCreateAck) => void
  ) => void;
  'room:join': (input: RoomJoinInput, ack: (res: RoomJoinAck) => void) => void;
  'room:leave': (ack: (res: GenericAck) => void) => void;
  'room:configure': (
    input: RoomConfigureInput,
    ack: (res: GenericAck) => void
  ) => void;
  'room:start_game': (ack: (res: GenericAck) => void) => void;
  'room:replay': (ack: (res: GenericAck) => void) => void;
  'proposal:submit_team': (
    input: ProposalSubmitInput,
    ack: (res: GenericAck) => void
  ) => void;
  'vote:cast': (input: VoteCastInput, ack: (res: GenericAck) => void) => void;
  'mission:submit_action': (
    input: MissionSubmitInput,
    ack: (res: GenericAck) => void
  ) => void;
  'assassin:guess_merlin': (
    input: AssassinGuessInput,
    ack: (res: GenericAck) => void
  ) => void;
  'connection:resync': (ack: (res: GenericAck) => void) => void;
}

export interface ServerToClientEvents {
  'room:state': (payload: PublicRoomState) => void;
  'room:player_joined': (payload: { playerId: string }) => void;
  'room:player_left': (payload: { playerId: string }) => void;
  'room:host_changed': (payload: { hostId: string }) => void;
  'room:config_updated': (payload: { config: RoomConfig }) => void;
  'game:started': (payload: PublicGameState) => void;
  'game:state': (payload: PublicGameState) => void;
  'game:role_info': (payload: PrivateRolePacket) => void;
  'phase:changed': (payload: { phase: Phase }) => void;
  'phase:proposal': (payload: PhaseProposalPayload) => void;
  'phase:vote': (payload: PhaseVotePayload) => void;
  'vote:tally': (payload: VoteTallyPayload) => void;
  'phase:mission': (payload: PhaseMissionPayload) => void;
  'mission:result': (payload: MissionResultPayload) => void;
  'phase:assassin': (payload: PhaseAssassinPayload) => void;
  'game:ended': (payload: GameEndedPayload) => void;
  'game:cleared': () => void;
  'player:disconnected': (payload: PlayerConnectivityPayload) => void;
  'player:reconnected': (payload: PlayerConnectivityPayload) => void;
  'error': (payload: ErrorPayload) => void;
}

export interface InterServerEvents {}

export interface SocketData {
  playerId: string;
  sessionToken: string;
  roomCode?: string;
}

export const ERROR_CODES = {
  UNAUTHORIZED: 'UNAUTHORIZED',
  ROOM_NOT_FOUND: 'ROOM_NOT_FOUND',
  ROOM_FULL: 'ROOM_FULL',
  NOT_IN_LOBBY: 'NOT_IN_LOBBY',
  NOT_HOST: 'NOT_HOST',
  NOT_LEADER: 'NOT_LEADER',
  INVALID_PHASE: 'INVALID_PHASE',
  INVALID_TEAM: 'INVALID_TEAM',
  INVALID_VOTE: 'INVALID_VOTE',
  INVALID_CARD: 'INVALID_CARD',
  INVALID_TARGET: 'INVALID_TARGET',
  ALREADY_VOTED: 'ALREADY_VOTED',
  ALREADY_SUBMITTED: 'ALREADY_SUBMITTED',
  RATE_LIMITED: 'RATE_LIMITED',
  INVALID_INPUT: 'INVALID_INPUT',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  ALREADY_IN_ROOM: 'ALREADY_IN_ROOM',
  GAME_IN_PROGRESS: 'GAME_IN_PROGRESS',
  INVALID_ROLE_CONFIG: 'INVALID_ROLE_CONFIG',
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];
