import type { PublicPlayer } from '@avalon/shared';

interface Props {
  members: PublicPlayer[];
  hostId: string;
  myPlayerId?: string;
}

export default function PlayerList({ members, hostId, myPlayerId }: Props) {
  return (
    <ul className="space-y-2">
      {members.map((m) => {
        const isMe = m.id === myPlayerId;
        const isHost = m.id === hostId;
        return (
          <li
            key={m.id}
            className="flex items-center justify-between bg-slate-900 rounded-md px-3 py-2 border border-slate-700"
          >
            <span className="flex items-center gap-2">
              <span
                className={`w-2 h-2 rounded-full ${
                  m.isConnected ? 'bg-emerald-500' : 'bg-slate-500'
                }`}
              />
              <span className="font-medium">
                {m.displayName}
                {isMe ? <span className="text-slate-500 text-xs ml-1">(you)</span> : null}
              </span>
            </span>
            {isHost ? (
              <span className="text-xs uppercase tracking-wide text-amber-400">
                Host
              </span>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
