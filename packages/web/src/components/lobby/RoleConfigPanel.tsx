import { Role, validateRoleConfig } from '@avalon/shared';

interface Props {
  selectedRoles: Role[];
  playerCount: number;
  isHost: boolean;
  onChange: (roles: Role[]) => void;
}

const OPTIONAL_ROLES: { role: Role; label: string; side: 'GOOD' | 'EVIL'; desc: string }[] = [
  { role: Role.MERLIN, side: 'GOOD', label: 'Merlin', desc: 'Sees evil (except Mordred). Loses if killed by Assassin.' },
  { role: Role.PERCIVAL, side: 'GOOD', label: 'Percival', desc: 'Sees Merlin and Morgana indistinguishably.' },
  { role: Role.ASSASSIN, side: 'EVIL', label: 'Assassin', desc: 'Tries to identify Merlin if Good wins three missions.' },
  { role: Role.MORDRED, side: 'EVIL', label: 'Mordred', desc: 'Hidden from Merlin.' },
  { role: Role.MORGANA, side: 'EVIL', label: 'Morgana', desc: 'Appears as Merlin to Percival.' },
  { role: Role.OBERON, side: 'EVIL', label: 'Oberon', desc: 'Hidden from other evil; sees no one.' },
];

export default function RoleConfigPanel({
  selectedRoles,
  playerCount,
  isHost,
  onChange,
}: Props) {
  const validation = validateRoleConfig(playerCount, selectedRoles);

  function toggle(role: Role) {
    if (!isHost) return;
    if (selectedRoles.includes(role)) {
      onChange(selectedRoles.filter((r) => r !== role));
    } else {
      onChange([...selectedRoles, role]);
    }
  }

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wide">
        Optional Roles {isHost ? null : <span className="text-slate-500 normal-case font-normal">(host only)</span>}
      </h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {OPTIONAL_ROLES.map(({ role, label, side, desc }) => {
          const on = selectedRoles.includes(role);
          return (
            <button
              key={role}
              type="button"
              disabled={!isHost}
              onClick={() => toggle(role)}
              className={`text-left p-2 rounded-md border transition ${
                on
                  ? side === 'EVIL'
                    ? 'bg-red-900/40 border-red-600'
                    : 'bg-blue-900/40 border-blue-600'
                  : 'bg-slate-900 border-slate-700 hover:border-slate-500'
              } ${!isHost ? 'opacity-70 cursor-not-allowed' : ''}`}
            >
              <div className="flex items-center justify-between">
                <span className="font-medium">{label}</span>
                <span
                  className={`text-xs uppercase ${
                    side === 'EVIL' ? 'text-red-400' : 'text-blue-400'
                  }`}
                >
                  {side}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1 leading-snug">{desc}</p>
            </button>
          );
        })}
      </div>
      {!validation.ok ? (
        <ul className="text-xs text-red-400 list-disc list-inside space-y-0.5">
          {validation.errors.map((e, i) => (
            <li key={i}>{e}</li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-emerald-400">Configuration valid for {playerCount} players.</p>
      )}
    </div>
  );
}
