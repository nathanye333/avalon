import { MAX_PLAYERS, MIN_PLAYERS, Role, validateRoleConfig } from '@avalon/shared';
import { useAppStore } from '../../stores/store.js';
import { useEmit } from '../../socket/hooks.js';
import { loadSession } from '../../lib/session.js';
import RoomCodeBadge from './RoomCodeBadge.js';
import PlayerList from './PlayerList.js';
import RoleConfigPanel from './RoleConfigPanel.js';
import GameOptionsPanel from './GameOptionsPanel.js';

export default function LobbyView() {
  const room = useAppStore((s) => s.room);
  const pushToast = useAppStore((s) => s.pushToast);
  const emit = useEmit();
  const session = loadSession();

  if (!room) return null;
  const lobby = room;

  const myPlayerId = session?.playerId;
  const isHost = myPlayerId === lobby.hostId;
  const playerCount = lobby.members.length;
  const validation = validateRoleConfig(playerCount, lobby.config.selectedRoles);
  const canStart =
    isHost &&
    playerCount >= MIN_PLAYERS &&
    playerCount <= MAX_PLAYERS &&
    validation.ok;

  async function onStart() {
    try {
      await emit('room:start_game');
    } catch (err) {
      pushToast('error', (err as { message?: string }).message ?? 'Could not start game');
    }
  }

  async function onConfigure(
    patch: Partial<{ selectedRoles: Role[]; publicMissionVotes: boolean }>
  ) {
    try {
      await emit('room:configure', {
        selectedRoles: patch.selectedRoles ?? lobby.config.selectedRoles,
        publicMissionVotes:
          patch.publicMissionVotes ?? lobby.config.publicMissionVotes ?? false,
      });
    } catch (err) {
      pushToast('error', (err as { message?: string }).message ?? 'Could not update config');
    }
  }

  return (
    <div className="flex-1 flex flex-col items-center p-4 sm:p-8">
      <div className="card max-w-3xl w-full space-y-6">
        <header className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">Lobby</h1>
            <p className="text-slate-400 text-sm">
              {playerCount} / {MAX_PLAYERS} players
              {playerCount < MIN_PLAYERS
                ? ` (need ${MIN_PLAYERS - playerCount} more)`
                : ''}
            </p>
          </div>
          <RoomCodeBadge code={lobby.code} />
        </header>

        <div className="grid md:grid-cols-2 gap-6">
          <section>
            <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wide mb-3">
              Players
            </h2>
            <PlayerList
              members={lobby.members}
              hostId={lobby.hostId}
              myPlayerId={myPlayerId}
            />
          </section>
          <section className="space-y-6">
            <RoleConfigPanel
              selectedRoles={lobby.config.selectedRoles}
              playerCount={playerCount}
              isHost={isHost}
              onChange={(selectedRoles) => onConfigure({ selectedRoles })}
            />
            <GameOptionsPanel
              publicMissionVotes={lobby.config.publicMissionVotes ?? false}
              isHost={isHost}
              onChange={(publicMissionVotes) => onConfigure({ publicMissionVotes })}
            />
          </section>
        </div>

        {isHost ? (
          <div className="pt-2 flex justify-end gap-3">
            <button
              className="btn-primary"
              disabled={!canStart}
              onClick={onStart}
            >
              Start game
            </button>
          </div>
        ) : (
          <p className="text-sm text-slate-400 text-center">
            Waiting for host to start the game.
          </p>
        )}
      </div>
    </div>
  );
}
