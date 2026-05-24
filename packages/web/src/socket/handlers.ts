import { RoomStatus } from '@avalon/shared';
import type { AppSocket } from './client.js';
import { useAppStore } from '../stores/store.js';

/**
 * Wires server -> store side effects. Returns a teardown function.
 */
export function attachSocketListeners(socket: AppSocket): () => void {
  const s = useAppStore.getState();

  const onConnect = () => {
    useAppStore.getState().setConnection({ status: 'connected' });
  };
  const onConnectError = (err: Error) => {
    useAppStore.getState().setConnection({ status: 'reconnecting' });
    useAppStore.getState().pushToast('error', `Connection: ${err.message}`);
  };
  const onDisconnect = () => {
    useAppStore.getState().setConnection({ status: 'reconnecting' });
  };

  socket.on('connect', onConnect);
  socket.on('connect_error', onConnectError);
  socket.on('disconnect', onDisconnect);

  socket.on('room:state', (room) => {
    useAppStore.getState().setRoom(room);
    if (room.status === RoomStatus.LOBBY) {
      useAppStore.getState().clearGameSession();
    }
  });
  socket.on('room:player_joined', () => {});
  socket.on('room:player_left', () => {});
  socket.on('room:host_changed', () => {});
  socket.on('room:config_updated', () => {});

  socket.on('game:started', (game) => {
    useAppStore.getState().setGame(game);
    useAppStore.getState().setGameEnd(undefined);
  });
  socket.on('game:state', (game) => {
    useAppStore.getState().setGame(game);
  });
  socket.on('game:role_info', (packet) => {
    useAppStore.getState().setMyRole(packet);
  });
  socket.on('phase:changed', () => {});
  socket.on('phase:proposal', () => {});
  socket.on('phase:vote', () => {});
  socket.on('vote:tally', (tally) => {
    useAppStore.getState().setVoteTally(tally);
  });
  socket.on('phase:mission', () => {});
  socket.on('mission:result', (result) => {
    useAppStore.getState().setMissionResult(result);
  });
  socket.on('phase:assassin', () => {});
  socket.on('game:ended', (end) => {
    useAppStore.getState().setGameEnd(end);
  });
  socket.on('game:cleared', () => {
    useAppStore.getState().clearGameSession();
  });
  socket.on('player:disconnected', ({ playerId }) => {
    useAppStore.getState().pushToast('info', `Player ${shortId(playerId)} disconnected`);
  });
  socket.on('player:reconnected', ({ playerId }) => {
    useAppStore.getState().pushToast('success', `Player ${shortId(playerId)} reconnected`);
  });
  socket.on('error', (err) => {
    useAppStore.getState().pushToast('error', err.message);
  });

  if (socket.connected) onConnect();

  void s;

  return () => {
    socket.off('connect', onConnect);
    socket.off('connect_error', onConnectError);
    socket.off('disconnect', onDisconnect);
    socket.off('room:state');
    socket.off('room:player_joined');
    socket.off('room:player_left');
    socket.off('room:host_changed');
    socket.off('room:config_updated');
    socket.off('game:started');
    socket.off('game:state');
    socket.off('game:role_info');
    socket.off('phase:changed');
    socket.off('phase:proposal');
    socket.off('phase:vote');
    socket.off('vote:tally');
    socket.off('phase:mission');
    socket.off('mission:result');
    socket.off('phase:assassin');
    socket.off('game:ended');
    socket.off('game:cleared');
    socket.off('player:disconnected');
    socket.off('player:reconnected');
    socket.off('error');
  };
}

function shortId(id: string): string {
  return id.slice(0, 6);
}
