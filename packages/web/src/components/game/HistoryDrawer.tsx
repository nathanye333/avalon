import { useState } from 'react';
import type { PublicGameState } from '@avalon/shared';

interface Props {
  game: PublicGameState;
}

export default function HistoryDrawer({ game }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <div className="card">
      <button
        type="button"
        className="text-sm text-slate-300 w-full text-left flex items-center justify-between"
        onClick={() => setOpen((s) => !s)}
      >
        <span>History</span>
        <span className="text-slate-500">{open ? 'hide' : 'show'}</span>
      </button>
      {open ? (
        <div className="mt-3 space-y-3 text-sm">
          {game.missions.map((m) => (
            <div key={m.missionNumber}>
              <div className="text-slate-300 font-semibold">
                Mission {m.missionNumber} ({m.requiredTeamSize} players
                {m.requiredFailsToFail > 1 ? `, ${m.requiredFailsToFail} fails to fail` : ''}
                ){' '}
                {m.result ? (
                  <span
                    className={
                      m.result === 'SUCCESS' ? 'text-blue-400' : 'text-red-400'
                    }
                  >
                    {m.result === 'SUCCESS' ? 'PASSED' : 'FAILED'} ({m.successCount}/
                    {m.failCount})
                  </span>
                ) : null}
              </div>
              <ul className="ml-3 mt-1 space-y-0.5 text-slate-400">
                {m.proposals.map((p) => {
                  const leader = game.players.find((pl) => pl.id === p.leaderId);
                  const teamNames = (p.team ?? [])
                    .map((id) => game.players.find((pl) => pl.id === id)?.displayName ?? '?')
                    .join(', ');
                  const voteSummary =
                    p.votes &&
                    Object.entries(p.votes)
                      .map(([id, vote]) => {
                        const name =
                          game.players.find((pl) => pl.id === id)?.displayName ?? '?';
                        return `${name}: ${vote === 'APPROVE' ? 'approve' : 'reject'}`;
                      })
                      .join(', ');
                  return (
                    <li key={p.roundNumber} className="text-xs">
                      Round {p.roundNumber}: {leader?.displayName ?? '?'} \u2192{' '}
                      {teamNames || '\u2014'}{' '}
                      {p.outcome ? (
                        <span
                          className={
                            p.outcome === 'APPROVED'
                              ? 'text-emerald-400'
                              : 'text-red-400'
                          }
                        >
                          {p.outcome}
                        </span>
                      ) : null}
                      {voteSummary ? (
                        <span className="block text-slate-500 mt-0.5">{voteSummary}</span>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
