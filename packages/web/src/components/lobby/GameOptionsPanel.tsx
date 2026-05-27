interface Props {
  publicMissionVotes: boolean;
  isHost: boolean;
  onChange: (publicMissionVotes: boolean) => void;
}

export default function GameOptionsPanel({
  publicMissionVotes,
  isHost,
  onChange,
}: Props) {
  return (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wide">
        Game options{' '}
        {isHost ? null : (
          <span className="text-slate-500 normal-case font-normal">(host only)</span>
        )}
      </h3>
      <label
        className={`flex items-start gap-3 p-3 rounded-md border transition ${
          publicMissionVotes
            ? 'bg-slate-800 border-amber-600'
            : 'bg-slate-900 border-slate-700'
        } ${!isHost ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer hover:border-slate-500'}`}
      >
        <input
          type="checkbox"
          className="mt-1"
          checked={publicMissionVotes}
          disabled={!isHost}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span>
          <span className="font-medium block">Public mission votes</span>
          <span className="text-xs text-slate-400 leading-snug">
            When enabled, each player&apos;s approve or reject vote is visible to everyone
            as soon as they cast it during team voting.
          </span>
        </span>
      </label>
    </div>
  );
}
