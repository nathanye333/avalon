import { create } from 'zustand';
import type {
  EndReason,
  GameEndedPayload,
  MissionCard,
  MissionResultPayload,
  Phase,
  PrivateRolePacket,
  PublicGameState,
  PublicRoomState,
  Vote,
  VoteTallyPayload,
} from '@avalon/shared';

export type ConnStatus = 'connecting' | 'connected' | 'reconnecting' | 'disconnected';

export interface ToastMessage {
  id: string;
  kind: 'info' | 'error' | 'success';
  text: string;
  ttl: number;
}

export interface AppState {
  connection: { status: ConnStatus; playerId?: string };
  room?: PublicRoomState;
  game?: PublicGameState;
  myRole?: PrivateRolePacket;

  // Transient UI state
  ui: {
    selectedTeam: string[];
    pendingVote?: Vote;
    pendingCard?: MissionCard;
    showRoleReveal: boolean;
    lastVoteTally?: VoteTallyPayload;
    lastMissionResult?: MissionResultPayload;
    gameEnd?: GameEndedPayload;
  };

  toasts: ToastMessage[];

  // Actions
  setConnection: (s: Partial<AppState['connection']>) => void;
  setRoom: (r?: PublicRoomState) => void;
  setGame: (g?: PublicGameState) => void;
  setMyRole: (r?: PrivateRolePacket) => void;
  toggleSelectedTeam: (playerId: string) => void;
  clearSelectedTeam: () => void;
  setPendingVote: (v?: Vote) => void;
  setPendingCard: (c?: MissionCard) => void;
  setShowRoleReveal: (b: boolean) => void;
  setVoteTally: (t?: VoteTallyPayload) => void;
  setMissionResult: (r?: MissionResultPayload) => void;
  setGameEnd: (e?: GameEndedPayload) => void;
  clearGameSession: () => void;
  pushToast: (kind: ToastMessage['kind'], text: string) => void;
  dismissToast: (id: string) => void;
}

export const useAppStore = create<AppState>((set, get) => ({
  connection: { status: 'connecting' },
  ui: { selectedTeam: [], showRoleReveal: false },
  toasts: [],

  setConnection: (s) =>
    set((prev) => ({ connection: { ...prev.connection, ...s } })),
  setRoom: (room) => set({ room }),
  setGame: (game) => {
    const prev = get();
    const phaseChanged = prev.game?.phase !== game?.phase;
    set({ game });
    if (phaseChanged) {
      set((s) => ({
        ui: {
          ...s.ui,
          selectedTeam: [],
          pendingVote: undefined,
          pendingCard: undefined,
        },
      }));
    }
  },
  setMyRole: (myRole) => {
    set({ myRole });
    if (myRole) set((s) => ({ ui: { ...s.ui, showRoleReveal: true } }));
  },
  toggleSelectedTeam: (playerId) => {
    const cur = get().ui.selectedTeam;
    const next = cur.includes(playerId)
      ? cur.filter((id) => id !== playerId)
      : [...cur, playerId];
    set((s) => ({ ui: { ...s.ui, selectedTeam: next } }));
  },
  clearSelectedTeam: () =>
    set((s) => ({ ui: { ...s.ui, selectedTeam: [] } })),
  setPendingVote: (v) =>
    set((s) => ({ ui: { ...s.ui, pendingVote: v } })),
  setPendingCard: (c) =>
    set((s) => ({ ui: { ...s.ui, pendingCard: c } })),
  setShowRoleReveal: (b) =>
    set((s) => ({ ui: { ...s.ui, showRoleReveal: b } })),
  setVoteTally: (t) =>
    set((s) => ({ ui: { ...s.ui, lastVoteTally: t } })),
  setMissionResult: (r) =>
    set((s) => ({ ui: { ...s.ui, lastMissionResult: r } })),
  setGameEnd: (e) =>
    set((s) => ({ ui: { ...s.ui, gameEnd: e } })),
  clearGameSession: () =>
    set({
      game: undefined,
      myRole: undefined,
      ui: {
        selectedTeam: [],
        showRoleReveal: false,
      },
    }),

  pushToast: (kind, text) => {
    const id = Math.random().toString(36).slice(2, 9);
    set((s) => ({
      toasts: [...s.toasts, { id, kind, text, ttl: Date.now() + 4_000 }],
    }));
  },
  dismissToast: (id) =>
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));

export type ResolvedPhase = Phase | 'WAITING';
export type EndReasonText = Record<EndReason, string>;

export const END_REASON_LABELS: EndReasonText = {
  THREE_MISSIONS_GOOD: 'Loyal Servants completed three missions.',
  THREE_MISSIONS_EVIL: 'Mordred\u2019s minions sabotaged three missions.',
  FIVE_REJECTIONS: 'Five team proposals were rejected in a row.',
  ASSASSIN_HIT: 'The Assassin found Merlin.',
  ASSASSIN_MISS: 'The Assassin missed Merlin.',
};
