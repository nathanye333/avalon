import type { ConnStatus } from '../../stores/store.js';

interface Props {
  status: ConnStatus;
}

export default function ConnectionStatusBanner({ status }: Props) {
  if (status === 'connected') return null;
  const bg =
    status === 'reconnecting'
      ? 'bg-amber-700'
      : status === 'disconnected'
      ? 'bg-red-700'
      : 'bg-slate-700';
  const text =
    status === 'connecting'
      ? 'Connecting to server\u2026'
      : status === 'reconnecting'
      ? 'Connection lost. Reconnecting\u2026'
      : 'Disconnected.';
  return (
    <div className={`${bg} text-white text-center text-sm py-1.5 shadow-md`}>
      {text}
    </div>
  );
}
