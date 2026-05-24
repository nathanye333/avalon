import { ERROR_CODES } from '@avalon/shared';
import { GameError } from '../game/errors.js';
import type { Broadcaster } from './broadcaster.js';
import type { Persister } from '../persistence/persister.js';
import { Room } from './Room.js';

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // Crockford-ish, no 0/O/1/I/L
const CODE_LENGTH = 5;
const MAX_CODE_GENERATION_ATTEMPTS = 16;

export class RoomManager {
  private rooms = new Map<string, Room>();
  private playerToRoom = new Map<string, string>();

  constructor(
    private readonly broadcaster: Broadcaster,
    private readonly persister: Persister
  ) {}

  /** Returns the room a player is currently a member of, if any. */
  getRoomForPlayer(playerId: string): Room | undefined {
    const code = this.playerToRoom.get(playerId);
    if (!code) return undefined;
    return this.rooms.get(code);
  }

  getRoom(code: string): Room | undefined {
    return this.rooms.get(code.toUpperCase());
  }

  hasRoom(code: string): boolean {
    return this.rooms.has(code.toUpperCase());
  }

  /** Generate a unique room code, retrying on collision. */
  generateUniqueCode(): string {
    for (let attempt = 0; attempt < MAX_CODE_GENERATION_ATTEMPTS; attempt++) {
      let code = '';
      for (let i = 0; i < CODE_LENGTH; i++) {
        code += CODE_ALPHABET.charAt(
          Math.floor(Math.random() * CODE_ALPHABET.length)
        );
      }
      if (!this.rooms.has(code)) return code;
    }
    throw new GameError(
      ERROR_CODES.INTERNAL_ERROR,
      'Could not generate a unique room code.'
    );
  }

  createRoom(input: { hostId: string; displayName: string; code?: string }): Room {
    const existing = this.playerToRoom.get(input.hostId);
    if (existing) {
      throw new GameError(ERROR_CODES.ALREADY_IN_ROOM, 'Already in a room.');
    }
    const code = (input.code ?? this.generateUniqueCode()).toUpperCase();
    if (this.rooms.has(code)) {
      throw new GameError(ERROR_CODES.INTERNAL_ERROR, 'Room code collision.');
    }
    const room = new Room(code, input.hostId, this.broadcaster, this.persister);
    this.rooms.set(code, room);
    room.addLobbyMember({ playerId: input.hostId, displayName: input.displayName });
    this.playerToRoom.set(input.hostId, code);
    return room;
  }

  joinRoom(input: { code: string; playerId: string; displayName: string }): Room {
    const code = input.code.toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      throw new GameError(ERROR_CODES.ROOM_NOT_FOUND, `Room ${code} not found.`);
    }
    if (this.playerToRoom.has(input.playerId)) {
      const currentCode = this.playerToRoom.get(input.playerId);
      if (currentCode !== code) {
        throw new GameError(
          ERROR_CODES.ALREADY_IN_ROOM,
          'You are already in another room.'
        );
      }
      // Already a member; idempotent.
      return room;
    }
    room.addLobbyMember({
      playerId: input.playerId,
      displayName: input.displayName,
    });
    this.playerToRoom.set(input.playerId, code);
    return room;
  }

  leaveRoom(playerId: string): void {
    const code = this.playerToRoom.get(playerId);
    if (!code) return;
    const room = this.rooms.get(code);
    if (!room) {
      this.playerToRoom.delete(playerId);
      return;
    }
    room.removeLobbyMember(playerId);
    this.playerToRoom.delete(playerId);
    if (room.isFullyEmpty() && room.publicRoomState().members.length === 0) {
      this.rooms.delete(code);
    }
  }

  /** Used by snapshot rehydration. */
  registerExisting(room: Room, memberIds: string[]): void {
    this.rooms.set(room.code, room);
    for (const pid of memberIds) {
      this.playerToRoom.set(pid, room.code);
    }
  }

  /** Iterate all rooms (used for housekeeping / abandoned reaper). */
  *all(): IterableIterator<Room> {
    for (const room of this.rooms.values()) yield room;
  }
}
