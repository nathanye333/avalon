import type { PrismaClient } from '@prisma/client';
import { RoomStatus, Side } from '@avalon/shared';
import type { Action } from '../game/actions.js';
import type { InternalGameState } from '../game/state.js';
import { logger } from '../lib/logger.js';
import type { Persister } from './persister.js';

interface ActiveGame {
  id: string;
  roomId: string;
  sequence: number;
}

/**
 * Writes the game audit log (GameEvent) and engine snapshot to SQLite.
 *
 * Each accepted action becomes:
 *   1. an append-only GameEvent row (sequence is monotonic per game), and
 *   2. a Game.snapshot + version update,
 * inside a single transaction so observers either see both or neither.
 *
 * On boot, `loadActiveGames()` reconstructs the in-memory engine state for
 * every non-completed game, allowing the RoomManager to rehydrate live rooms
 * after a crash.
 */
export class SnapshotPersister implements Persister {
  /** roomCode -> active game info. */
  private active = new Map<string, ActiveGame>();

  constructor(private readonly prisma: PrismaClient) {}

  async recordGameStarted({
    roomCode,
    initialState,
  }: {
    roomCode: string;
    initialState: InternalGameState;
  }): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      // Upsert Room. `code` is unique; we use it to find the FK target.
      const room = await tx.room.upsert({
        where: { code: roomCode },
        create: {
          code: roomCode,
          hostId: initialState.players.find((p) => p.isHost)?.id ?? initialState.players[0]!.id,
          status: RoomStatus.IN_GAME,
          config: JSON.stringify(initialState.config),
        },
        update: {
          status: RoomStatus.IN_GAME,
          config: JSON.stringify(initialState.config),
        },
      });

      // Sync RoomMember rows.
      await tx.roomMember.deleteMany({ where: { roomId: room.id } });
      for (const p of initialState.players) {
        await tx.roomMember.create({
          data: {
            roomId: room.id,
            playerId: p.id,
            seatIndex: p.seatIndex,
            isConnected: p.isConnected,
          },
        });
      }

      const game = await tx.game.create({
        data: {
          roomId: room.id,
          rngSeed: initialState.rngSeed,
          snapshot: JSON.stringify(initialState),
          version: 0,
        },
      });

      for (const [playerId, role] of Object.entries(initialState.assignments)) {
        await tx.playerRoleAssignment.create({
          data: { gameId: game.id, playerId, role },
        });
      }

      this.active.set(roomCode, {
        id: game.id,
        roomId: room.id,
        sequence: 0,
      });
    });
  }

  async recordAction({
    roomCode,
    action,
    nextState,
  }: {
    roomCode: string;
    action: Action;
    nextState: InternalGameState;
  }): Promise<void> {
    const game = this.active.get(roomCode);
    if (!game) {
      logger.warn('recordAction without active game; skipping', { roomCode, action: action.type });
      return;
    }
    const sequence = game.sequence + 1;
    await this.prisma.$transaction(async (tx) => {
      await tx.gameEvent.create({
        data: {
          gameId: game.id,
          sequence,
          type: action.type,
          payload: JSON.stringify(redactAction(action)),
        },
      });
      await tx.game.update({
        where: { id: game.id },
        data: {
          snapshot: JSON.stringify(nextState),
          version: { increment: 1 },
        },
      });
    });
    game.sequence = sequence;
  }

  async recordGameEnded({
    roomCode,
    finalState,
  }: {
    roomCode: string;
    finalState: InternalGameState;
  }): Promise<void> {
    const game = this.active.get(roomCode);
    if (!game) return;
    await this.prisma.$transaction(async (tx) => {
      await tx.game.update({
        where: { id: game.id },
        data: {
          endedAt: new Date(),
          winningSide:
            finalState.winner === Side.GOOD
              ? Side.GOOD
              : finalState.winner === Side.EVIL
              ? Side.EVIL
              : null,
        },
      });
      await tx.room.update({
        where: { id: game.roomId },
        data: { status: RoomStatus.COMPLETED },
      });
    });
    this.active.delete(roomCode);
  }

  /**
   * Loads every game that has not ended yet. The caller (server bootstrap)
   * uses the returned snapshots to rehydrate Room instances into the
   * RoomManager so that an interrupted match can be resumed.
   */
  async loadActiveGames(): Promise<
    {
      roomCode: string;
      hostId: string;
      gameId: string;
      sequence: number;
      state: InternalGameState;
    }[]
  > {
    const games = await this.prisma.game.findMany({
      where: { endedAt: null },
      include: { room: true, events: { orderBy: { sequence: 'desc' }, take: 1 } },
    });
    const out: {
      roomCode: string;
      hostId: string;
      gameId: string;
      sequence: number;
      state: InternalGameState;
    }[] = [];
    for (const g of games) {
      try {
        const parsed = JSON.parse(g.snapshot) as InternalGameState;
        const lastSeq = g.events[0]?.sequence ?? 0;
        out.push({
          roomCode: g.room.code,
          hostId: g.room.hostId,
          gameId: g.id,
          sequence: lastSeq,
          state: parsed,
        });
        this.active.set(g.room.code, {
          id: g.id,
          roomId: g.roomId,
          sequence: lastSeq,
        });
      } catch (err) {
        logger.error('failed to parse snapshot for game; skipping', {
          gameId: g.id,
          err: String(err),
        });
      }
    }
    return out;
  }
}

/**
 * Strip transient fields from actions before writing to the audit log so the
 * stored payload is a faithful, reproducible record without dragging seating
 * info around for every event.
 */
function redactAction(action: Action): unknown {
  switch (action.type) {
    case 'START_GAME':
      return {
        type: action.type,
        rngSeed: action.rngSeed,
        config: action.config,
        seating: action.seating.map((s) => ({
          playerId: s.playerId,
          isHost: s.isHost,
        })),
      };
    case 'CAST_VOTE':
      return { type: action.type, playerId: action.playerId, vote: action.vote };
    case 'SUBMIT_TEAM':
      return { type: action.type, playerId: action.playerId, team: action.team };
    case 'SUBMIT_MISSION_CARD':
      return { type: action.type, playerId: action.playerId, card: action.card };
    case 'GUESS_MERLIN':
      return { type: action.type, playerId: action.playerId, targetId: action.targetId };
    case 'PLAYER_DISCONNECT':
    case 'PLAYER_RECONNECT':
      return { type: action.type, playerId: action.playerId };
  }
}
