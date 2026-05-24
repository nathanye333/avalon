import {
  Phase,
  type EndReason,
  type MissionCard,
  type MissionState,
  type PublicPlayer,
  type Role,
  type RoomConfig,
  type Side,
  type Vote,
} from '@avalon/shared';

/**
 * Full server-side state. Hidden fields (`assignments`, `pendingVotes`,
 * `pendingMissionCards`) MUST NEVER be sent to clients directly. Use
 * `view.ts` to project a public state per viewer.
 */
export interface InternalGameState {
  phase: Phase;
  rngSeed: string;
  config: RoomConfig;

  /** Stable seat order; index === seatIndex. */
  players: PublicPlayer[];

  /** playerId -> Role. Hidden. */
  assignments: Record<string, Role>;

  /** seatIndex of the current proposal leader. */
  currentLeaderSeat: number;

  /** Mission number (1..5). */
  currentMission: number;

  /** Per-mission state, indexed by missionNumber - 1. Mission 1..5. */
  missions: MissionState[];

  /** Pending team for the current proposal (null if not yet submitted). */
  pendingTeam: string[] | null;

  /** Hidden votes for the active proposal. Cleared on transition. */
  pendingVotes: Record<string, Vote>;

  /** Hidden mission cards for the active mission. Cleared on transition. */
  pendingMissionCards: Record<string, MissionCard>;

  winner?: Side;
  endReason?: EndReason;

  /** assassinId is set during the ASSASSIN phase if Assassin/Merlin in play. */
  assassinId?: string;
}
