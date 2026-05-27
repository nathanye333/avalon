import {
  ERROR_CODES,
  MAX_PLAYERS,
  MIN_PLAYERS,
  Phase,
  Role,
  RoomStatus,
  Side,
  validateRoleConfig,
  type GameEndedPayload,
  type MissionResultPayload,
  type PhaseAssassinPayload,
  type PhaseMissionPayload,
  type PhaseProposalPayload,
  type PhaseVotePayload,
  type PublicGameState,
  type PublicPlayer,
  type PublicRoomState,
  type RoomConfig,
  type Vote,
  type VoteTallyPayload,
} from '@avalon/shared';

import type { Action, DomainEvent } from '../game/actions.js';
import { GameError } from '../game/errors.js';
import { reduce } from '../game/engine.js';
import { randomSeed } from '../game/rng.js';
import type { InternalGameState } from '../game/state.js';
import { publicView, rolePacketFor } from '../game/view.js';
import type { Broadcaster } from './broadcaster.js';
import type { Persister } from '../persistence/persister.js';

const DEFAULT_CONFIG: RoomConfig = {
  selectedRoles: [Role.MERLIN, Role.ASSASSIN],
  publicMissionVotes: false,
};

interface LobbyMember extends PublicPlayer {}

export class Room {
  public readonly code: string;
  public hostId: string;
  public status: RoomStatus = RoomStatus.LOBBY;
  public config: RoomConfig = { ...DEFAULT_CONFIG };

  /** Members of the lobby before the game starts. After START_GAME the engine's player list takes over. */
  private lobbyMembers: LobbyMember[] = [];
  /** playerId -> Set<socketId>. Multi-tab support. */
  private socketsByPlayer = new Map<string, Set<string>>();
  /** Reverse index: socketId -> playerId. */
  private playerBySocket = new Map<string, string>();

  private engine: InternalGameState | undefined;

  constructor(
    code: string,
    hostId: string,
    private readonly broadcaster: Broadcaster,
    private readonly persister: Persister
  ) {
    this.code = code;
    this.hostId = hostId;
  }

  // ---------------------------------------------------------------------------
  // Membership
  // ---------------------------------------------------------------------------

  hasPlayer(playerId: string): boolean {
    if (this.engine) return this.engine.players.some((p) => p.id === playerId);
    return this.lobbyMembers.some((m) => m.id === playerId);
  }

  /** Adds a player to the lobby. Returns the seat index. */
  addLobbyMember(input: { playerId: string; displayName: string }): number {
    if (this.status !== RoomStatus.LOBBY) {
      throw new GameError(ERROR_CODES.GAME_IN_PROGRESS, 'Game already started.');
    }
    if (this.lobbyMembers.length >= MAX_PLAYERS) {
      throw new GameError(ERROR_CODES.ROOM_FULL, `Room full (max ${MAX_PLAYERS}).`);
    }
    if (this.lobbyMembers.some((m) => m.id === input.playerId)) {
      throw new GameError(ERROR_CODES.ALREADY_IN_ROOM, 'Already in room.');
    }
    const seatIndex = this.lobbyMembers.length;
    this.lobbyMembers.push({
      id: input.playerId,
      displayName: input.displayName,
      seatIndex,
      isConnected: true,
      isHost: input.playerId === this.hostId,
    });
    this.broadcaster.emitToRoom(this.code, 'room:player_joined', {
      playerId: input.playerId,
    });
    this.broadcastRoomState();
    return seatIndex;
  }

  removeLobbyMember(playerId: string): void {
    if (this.status !== RoomStatus.LOBBY) return;
    const idx = this.lobbyMembers.findIndex((m) => m.id === playerId);
    if (idx === -1) return;
    this.lobbyMembers.splice(idx, 1);
    this.lobbyMembers.forEach((m, i) => (m.seatIndex = i));
    if (this.hostId === playerId && this.lobbyMembers.length > 0) {
      const newHost = this.lobbyMembers[0]!;
      this.hostId = newHost.id;
      newHost.isHost = true;
      this.broadcaster.emitToRoom(this.code, 'room:host_changed', {
        hostId: newHost.id,
      });
    }
    this.broadcaster.emitToRoom(this.code, 'room:player_left', { playerId });
    this.broadcastRoomState();
  }

  setConfig(playerId: string, config: RoomConfig): void {
    if (this.status !== RoomStatus.LOBBY) {
      throw new GameError(ERROR_CODES.NOT_IN_LOBBY, 'Configuration is locked once the game has started.');
    }
    if (playerId !== this.hostId) {
      throw new GameError(ERROR_CODES.NOT_HOST, 'Only the host can change config.');
    }
    const validation = validateRoleConfig(this.lobbyMembers.length || MIN_PLAYERS, config.selectedRoles);
    // We allow saving a config that's not yet valid for the current count
    // (host can change later); we only validate strictly on START_GAME.
    void validation;
    this.config = {
      selectedRoles: [...config.selectedRoles],
      publicMissionVotes: config.publicMissionVotes ?? false,
    };
    this.broadcaster.emitToRoom(this.code, 'room:config_updated', {
      config: this.config,
    });
    this.broadcastRoomState();
  }

  // ---------------------------------------------------------------------------
  // Socket attach / detach (multi-tab + reconnect)
  // ---------------------------------------------------------------------------

  attachSocket(playerId: string, socketId: string): void {
    let set = this.socketsByPlayer.get(playerId);
    if (!set) {
      set = new Set();
      this.socketsByPlayer.set(playerId, set);
    }
    const wasOffline = set.size === 0;
    set.add(socketId);
    this.playerBySocket.set(socketId, playerId);

    if (wasOffline) {
      if (this.engine && this.status === RoomStatus.IN_GAME) {
        // Reflect connectivity in engine state.
        this.applyAction({ type: 'PLAYER_RECONNECT', playerId }).catch(() => {});
      } else {
        const member = this.lobbyMembers.find((m) => m.id === playerId);
        if (member) member.isConnected = true;
      }
      this.broadcaster.emitToRoom(this.code, 'player:reconnected', { playerId });
      this.broadcastRoomState();
    }

    // Resync this socket with the latest snapshot.
    const room = this.publicRoomState();
    this.broadcaster.emitToPlayer(playerId, 'room:state', room);
    if (this.engine) {
      this.broadcaster.emitToPlayer(playerId, 'game:state', this.publicGameState()!);
      try {
        const packet = rolePacketFor(this.engine, playerId);
        this.broadcaster.emitToPlayer(playerId, 'game:role_info', packet);
      } catch {
        // No role assigned (e.g., spectator) — ignore.
      }
    }
  }

  detachSocket(socketId: string): void {
    const playerId = this.playerBySocket.get(socketId);
    if (!playerId) return;
    this.playerBySocket.delete(socketId);
    const set = this.socketsByPlayer.get(playerId);
    if (!set) return;
    set.delete(socketId);
    if (set.size === 0) {
      this.socketsByPlayer.delete(playerId);
      if (this.engine && this.status === RoomStatus.IN_GAME) {
        this.applyAction({ type: 'PLAYER_DISCONNECT', playerId }).catch(() => {});
      } else {
        const member = this.lobbyMembers.find((m) => m.id === playerId);
        if (member) member.isConnected = false;
      }
      this.broadcaster.emitToRoom(this.code, 'player:disconnected', { playerId });
      this.broadcastRoomState();
    }
  }

  isFullyEmpty(): boolean {
    return this.socketsByPlayer.size === 0;
  }

  hasAnyConnectedSocket(): boolean {
    return this.socketsByPlayer.size > 0;
  }

  // ---------------------------------------------------------------------------
  // Game lifecycle
  // ---------------------------------------------------------------------------

  /**
   * After a completed game, return everyone to the lobby with the same roster so
   * the host can start a rematch.
   */
  replayToLobby(playerId: string): void {
    if (playerId !== this.hostId) {
      throw new GameError(ERROR_CODES.NOT_HOST, 'Only the host can start a rematch.');
    }
    if (this.status !== RoomStatus.COMPLETED || !this.engine) {
      throw new GameError(
        ERROR_CODES.INVALID_PHASE,
        'Can only replay after a finished game.'
      );
    }

    this.lobbyMembers = this.engine.players.map((p, seatIndex) => ({
      id: p.id,
      displayName: p.displayName,
      seatIndex,
      isConnected: this.socketsByPlayer.has(p.id),
      isHost: p.id === this.hostId,
    }));
    this.engine = undefined;
    this.status = RoomStatus.LOBBY;

    this.broadcastRoomState();
    this.broadcaster.emitToRoom(this.code, 'game:cleared');
  }

  async startGame(playerId: string, rngSeed: string = randomSeed()): Promise<void> {
    if (playerId !== this.hostId) {
      throw new GameError(ERROR_CODES.NOT_HOST, 'Only the host can start the game.');
    }
    if (this.status !== RoomStatus.LOBBY) {
      throw new GameError(ERROR_CODES.GAME_IN_PROGRESS, 'Game already in progress.');
    }
    if (this.lobbyMembers.length < MIN_PLAYERS) {
      throw new GameError(
        ERROR_CODES.INVALID_INPUT,
        `Need at least ${MIN_PLAYERS} players to start.`
      );
    }
    const validation = validateRoleConfig(this.lobbyMembers.length, this.config.selectedRoles);
    if (!validation.ok) {
      throw new GameError(
        ERROR_CODES.INVALID_ROLE_CONFIG,
        validation.errors.join(' ')
      );
    }

    const action: Action = {
      type: 'START_GAME',
      config: this.config,
      rngSeed,
      seating: this.lobbyMembers.map((m) => ({
        playerId: m.id,
        displayName: m.displayName,
        isHost: m.id === this.hostId,
      })),
    };

    const { state, events } = reduce(undefined, action);
    this.engine = state;
    this.status = RoomStatus.IN_GAME;

    await this.persister.recordGameStarted({
      roomCode: this.code,
      initialState: state,
    });

    // Send the room transition.
    this.broadcastRoomState();
    // Then send each player their private role info.
    for (const player of state.players) {
      try {
        const packet = rolePacketFor(state, player.id);
        this.broadcaster.emitToPlayer(player.id, 'game:role_info', packet);
      } catch (err) {
        void err;
      }
    }
    // Then send the public game start.
    this.broadcaster.emitToRoom(this.code, 'game:started', this.publicGameState()!);
    this.broadcaster.emitToRoom(this.code, 'game:state', this.publicGameState()!);
    this.dispatchDomainEvents(events);

    await this.persister.recordAction({
      roomCode: this.code,
      action,
      nextState: state,
    });
  }

  /**
   * Dispatch a player-driven action through the engine. Errors are propagated
   * to the caller (handler) which converts them to socket acks.
   */
  async applyAction(action: Action): Promise<void> {
    if (!this.engine) {
      throw new GameError(ERROR_CODES.INVALID_PHASE, 'No active game.');
    }
    const result = reduce(this.engine, action);
    const previousPhase = this.engine.phase;
    this.engine = result.state;

    await this.persister.recordAction({
      roomCode: this.code,
      action,
      nextState: result.state,
    });

    // Always re-broadcast public state after an accepted action.
    this.broadcaster.emitToRoom(this.code, 'game:state', this.publicGameState()!);

    this.dispatchDomainEvents(result.events);

    if (
      this.engine.phase === Phase.GAME_OVER &&
      previousPhase !== Phase.GAME_OVER
    ) {
      this.status = RoomStatus.COMPLETED;
      await this.persister.recordGameEnded({
        roomCode: this.code,
        finalState: this.engine,
      });
      this.broadcastRoomState();
    }
  }

  // ---------------------------------------------------------------------------
  // Domain event -> socket emission
  // ---------------------------------------------------------------------------

  private dispatchDomainEvents(events: DomainEvent[]): void {
    if (!this.engine) return;
    for (const ev of events) {
      switch (ev.type) {
        case 'PHASE_CHANGED':
          this.broadcaster.emitToRoom(this.code, 'phase:changed', {
            phase: ev.phase as Phase,
          });
          break;
        case 'PROPOSAL_OPENED': {
          const payload: PhaseProposalPayload = {
            leaderId: ev.leaderId,
            missionNumber: ev.missionNumber,
            proposalRound: ev.proposalRound,
            voteTrack: ev.proposalRound,
            requiredTeamSize: ev.requiredTeamSize,
          };
          this.broadcaster.emitToRoom(this.code, 'phase:proposal', payload);
          break;
        }
        case 'TEAM_PROPOSED': {
          const leaderSeat = this.engine.currentLeaderSeat;
          const leaderId = this.engine.players[leaderSeat]?.id ?? '';
          const payload: PhaseVotePayload = {
            leaderId,
            proposedTeam: ev.team,
            missionNumber: ev.missionNumber,
            proposalRound: ev.proposalRound,
          };
          this.broadcaster.emitToRoom(this.code, 'phase:vote', payload);
          break;
        }
        case 'VOTE_TALLIED': {
          let approve = 0;
          let reject = 0;
          for (const v of Object.values(ev.perPlayerVote) as Vote[]) {
            if (v === 'APPROVE') approve++;
            else reject++;
          }
          const payload: VoteTallyPayload = {
            missionNumber: ev.missionNumber,
            proposalRound: ev.proposalRound,
            perPlayerVote: ev.perPlayerVote,
            approveCount: approve,
            rejectCount: reject,
            outcome: ev.outcome,
          };
          this.broadcaster.emitToRoom(this.code, 'vote:tally', payload);
          break;
        }
        case 'MISSION_RESULT': {
          const payload: MissionResultPayload = {
            missionNumber: ev.missionNumber,
            successCount: ev.successCount,
            failCount: ev.failCount,
            result: ev.result,
          };
          this.broadcaster.emitToRoom(this.code, 'mission:result', payload);
          break;
        }
        case 'ASSASSIN_OPENED': {
          const payload: PhaseAssassinPayload = {
            assassinId: ev.assassinId,
            merlinCandidates: ev.merlinCandidates,
          };
          this.broadcaster.emitToRoom(this.code, 'phase:assassin', payload);
          break;
        }
        case 'GAME_ENDED': {
          if (!this.engine) break;
          const payload: GameEndedPayload = {
            winner: ev.winner === 'GOOD' ? Side.GOOD : Side.EVIL,
            reason: ev.reason as GameEndedPayload['reason'],
            fullReveal: Object.entries(this.engine.assignments).map(
              ([playerId, role]) => ({ playerId, role })
            ),
          };
          this.broadcaster.emitToRoom(this.code, 'game:ended', payload);
          break;
        }
        case 'PLAYER_CONNECTIVITY':
          // Already broadcast via attachSocket / detachSocket.
          break;
      }
    }

    // After PROPOSAL_OPENED of a NEW MISSION (not a re-proposal), we also
    // want to send the mission team payload when transitioning into MISSION.
    // The phase:mission payload is emitted right when phase becomes MISSION.
    if (this.engine.phase === Phase.MISSION) {
      const mission = this.engine.missions[this.engine.currentMission - 1];
      const proposal = mission?.proposals[mission.proposals.length - 1];
      if (mission && proposal && proposal.team) {
        const payload: PhaseMissionPayload = {
          teamMemberIds: proposal.team,
          missionNumber: mission.missionNumber,
        };
        this.broadcaster.emitToRoom(this.code, 'phase:mission', payload);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Public projections
  // ---------------------------------------------------------------------------

  publicRoomState(): PublicRoomState {
    return {
      code: this.code,
      hostId: this.hostId,
      status: this.status,
      config: this.config,
      members: this.engine
        ? this.engine.players.map((p) => ({ ...p, isHost: p.id === this.hostId }))
        : this.lobbyMembers.map((m) => ({ ...m, isHost: m.id === this.hostId })),
    };
  }

  publicGameState(): PublicGameState | undefined {
    return this.engine ? publicView(this.engine) : undefined;
  }

  rolePacket(playerId: string) {
    if (!this.engine) return undefined;
    return rolePacketFor(this.engine, playerId);
  }

  private broadcastRoomState(): void {
    this.broadcaster.emitToRoom(this.code, 'room:state', this.publicRoomState());
  }

  // ---------------------------------------------------------------------------
  // Snapshot helpers (used by persistence layer for crash recovery)
  // ---------------------------------------------------------------------------

  getEngineState(): InternalGameState | undefined {
    return this.engine;
  }

  hydrateFromSnapshot(state: InternalGameState): void {
    this.engine = state;
    this.status = state.phase === Phase.GAME_OVER ? RoomStatus.COMPLETED : RoomStatus.IN_GAME;
  }
}
