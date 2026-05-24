import type { PrismaClient } from '@prisma/client';
import { newSessionToken } from '../../lib/ids.js';

export interface SessionRecord {
  playerId: string;
  sessionToken: string;
  displayName: string;
}

export class SessionRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async createGuest(displayName: string): Promise<SessionRecord> {
    const sessionToken = newSessionToken();
    const player = await this.prisma.player.create({
      data: {
        displayName,
        sessionToken,
      },
    });
    return {
      playerId: player.id,
      sessionToken: player.sessionToken,
      displayName: player.displayName,
    };
  }

  /** Returns the session if (playerId, sessionToken) matches, else null. */
  async resolve(playerId: string, sessionToken: string): Promise<SessionRecord | null> {
    const player = await this.prisma.player.findUnique({
      where: { id: playerId },
    });
    if (!player) return null;
    if (player.sessionToken !== sessionToken) return null;
    await this.prisma.player.update({
      where: { id: player.id },
      data: { lastSeenAt: new Date() },
    });
    return {
      playerId: player.id,
      sessionToken: player.sessionToken,
      displayName: player.displayName,
    };
  }

  async updateDisplayName(playerId: string, displayName: string): Promise<void> {
    await this.prisma.player.update({
      where: { id: playerId },
      data: { displayName },
    });
  }
}
