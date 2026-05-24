import { useState } from 'react';

export default function RoomCodeBadge({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* ignore */
    }
  };
  return (
    <button
      onClick={onCopy}
      className="px-3 py-1.5 rounded-md bg-slate-800 border border-slate-700 hover:border-blue-500 transition font-mono tracking-widest text-lg"
      title="Click to copy"
    >
      {code} {copied ? <span className="text-emerald-400 text-xs">copied</span> : null}
    </button>
  );
}
