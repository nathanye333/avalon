import { useEffect } from 'react';
import { useAppStore } from '../../stores/store.js';

export default function ToastStack() {
  const toasts = useAppStore((s) => s.toasts);
  const dismiss = useAppStore((s) => s.dismissToast);

  useEffect(() => {
    if (toasts.length === 0) return;
    const timers = toasts.map((t) => {
      const remaining = Math.max(0, t.ttl - Date.now());
      return setTimeout(() => dismiss(t.id), remaining);
    });
    return () => timers.forEach(clearTimeout);
  }, [toasts, dismiss]);

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 flex flex-col gap-2 z-50">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`px-4 py-2 rounded-md shadow-lg text-sm max-w-xs ${
            t.kind === 'error'
              ? 'bg-red-700 text-white'
              : t.kind === 'success'
              ? 'bg-emerald-700 text-white'
              : 'bg-slate-700 text-white'
          }`}
          onClick={() => dismiss(t.id)}
        >
          {t.text}
        </div>
      ))}
    </div>
  );
}
