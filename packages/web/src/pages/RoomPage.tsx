import { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Phase, RoomStatus } from '@avalon/shared';
import { useAppStore } from '../stores/store.js';
import { useEmit } from '../socket/hooks.js';
import { loadSession } from '../lib/session.js';
import LobbyView from '../components/lobby/LobbyView.js';
import GameView from '../components/game/GameView.js';

export default function RoomPage() {
  const { code: paramCode } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const room = useAppStore((s) => s.room);
  const game = useAppStore((s) => s.game);
  const status = useAppStore((s) => s.connection.status);
  const pushToast = useAppStore((s) => s.pushToast);
  const emit = useEmit();

  useEffect(() => {
    if (status !== 'connected') return;
    if (!paramCode) return;

    const session = loadSession();
    if (!session) {
      navigate('/');
      return;
    }

    if (room && room.code === paramCode.toUpperCase()) return;

    (async () => {
      try {
        await emit('room:join', {
          code: paramCode.toUpperCase(),
          displayName: session.displayName,
        });
      } catch (err) {
        const message = (err as { message?: string }).message ?? 'Could not join room';
        pushToast('error', message);
        navigate('/');
      }
    })();
  }, [paramCode, status, room, emit, navigate, pushToast]);

  if (!room) {
    return (
      <div className="flex-1 flex items-center justify-center p-8">
        <div className="card max-w-md w-full text-center text-slate-400">
          Joining room {paramCode}\u2026
        </div>
      </div>
    );
  }

  if (room.status === RoomStatus.LOBBY) return <LobbyView />;
  if (game && game.phase !== Phase.LOBBY) return <GameView />;

  return (
    <div className="flex-1 flex items-center justify-center p-8">
      <div className="card max-w-md w-full text-center text-slate-400">
        Loading game state\u2026
      </div>
    </div>
  );
}
