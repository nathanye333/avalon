import { useEffect } from 'react';
import { Route, Routes } from 'react-router-dom';
import { getSocket } from './socket/client.js';
import { attachSocketListeners } from './socket/handlers.js';
import { useAppStore } from './stores/store.js';
import HomePage from './pages/HomePage.js';
import RoomPage from './pages/RoomPage.js';
import ConnectionStatusBanner from './components/common/ConnectionStatusBanner.js';
import ToastStack from './components/common/ToastStack.js';

export default function App() {
  useEffect(() => {
    const socket = getSocket();
    const teardown = attachSocketListeners(socket);
    if (!socket.connected) socket.connect();
    return teardown;
  }, []);

  const status = useAppStore((s) => s.connection.status);

  return (
    <div className="min-h-screen flex flex-col">
      <ConnectionStatusBanner status={status} />
      <main className="flex-1 flex flex-col">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/room/:code" element={<RoomPage />} />
        </Routes>
      </main>
      <ToastStack />
    </div>
  );
}
