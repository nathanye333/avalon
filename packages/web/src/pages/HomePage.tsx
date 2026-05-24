import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useEmit } from '../socket/hooks.js';
import { saveSession, loadSession } from '../lib/session.js';
import { refreshSocketAuth } from '../socket/client.js';
import { useAppStore } from '../stores/store.js';
import type { SessionInfo } from '@avalon/shared';

export default function HomePage() {
  const navigate = useNavigate();
  const emit = useEmit();
  const pushToast = useAppStore((s) => s.pushToast);

  const stored = loadSession();
  const [displayName, setDisplayName] = useState(stored?.displayName ?? '');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSession = (session: SessionInfo) => {
    saveSession({
      playerId: session.playerId,
      sessionToken: session.sessionToken,
      displayName: session.displayName,
    });
    refreshSocketAuth(session.playerId, session.sessionToken);
  };

  async function onCreate() {
    if (!displayName.trim()) {
      pushToast('error', 'Pick a display name first');
      return;
    }
    setBusy(true);
    try {
      const res = (await emit('room:create', {
        displayName: displayName.trim(),
      })) as { code: string; session: SessionInfo };
      handleSession(res.session);
      navigate(`/room/${res.code}`);
    } catch (err) {
      pushToast('error', (err as { message?: string }).message ?? 'Could not create room');
    } finally {
      setBusy(false);
    }
  }

  async function onJoin() {
    if (!displayName.trim()) {
      pushToast('error', 'Pick a display name first');
      return;
    }
    if (!code.trim()) {
      pushToast('error', 'Enter a room code');
      return;
    }
    setBusy(true);
    try {
      const res = (await emit('room:join', {
        displayName: displayName.trim(),
        code: code.trim().toUpperCase(),
      })) as { code: string; session: SessionInfo };
      handleSession(res.session);
      navigate(`/room/${res.code}`);
    } catch (err) {
      pushToast('error', (err as { message?: string }).message ?? 'Could not join room');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex-1 flex items-center justify-center p-8">
      <div className="card max-w-md w-full space-y-6">
        <header>
          <h1 className="text-3xl font-bold tracking-tight">Avalon</h1>
          <p className="text-slate-400 text-sm">
            Multiplayer social deduction. 5\u201310 players.
          </p>
        </header>

        <div className="space-y-2">
          <label className="block text-sm text-slate-300">Display name</label>
          <input
            className="input w-full"
            placeholder="Your name"
            value={displayName}
            maxLength={24}
            onChange={(e) => setDisplayName(e.target.value)}
          />
        </div>

        <div className="space-y-3">
          <button
            className="btn-primary w-full"
            onClick={onCreate}
            disabled={busy}
          >
            Create new room
          </button>

          <div className="flex items-center gap-2 text-slate-500 text-xs">
            <div className="flex-1 border-t border-slate-700" />
            OR
            <div className="flex-1 border-t border-slate-700" />
          </div>

          <div className="space-y-2">
            <label className="block text-sm text-slate-300">Room code</label>
            <div className="flex gap-2">
              <input
                className="input flex-1 uppercase tracking-widest"
                placeholder="ABCDE"
                value={code}
                maxLength={5}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
              />
              <button className="btn-secondary" onClick={onJoin} disabled={busy}>
                Join
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
