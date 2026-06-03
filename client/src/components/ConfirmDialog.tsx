import { useState, useEffect, useCallback } from 'react';

let _showConfirm: ((msg: string) => Promise<boolean>) | null = null;

export function showConfirm(msg: string): Promise<boolean> {
  return _showConfirm ? _showConfirm(msg) : Promise.resolve(false);
}

export default function ConfirmDialog() {
  const [msg, setMsg] = useState('');
  const [visible, setVisible] = useState(false);
  const [resolve, setResolve] = useState<((v: boolean) => void) | null>(null);

  const show = useCallback((m: string) => {
    return new Promise<boolean>((res) => {
      setMsg(m);
      setResolve(() => res);
      setVisible(true);
    });
  }, []);

  useEffect(() => {
    _showConfirm = show;
    return () => { _showConfirm = null; };
  }, [show]);

  const answer = (v: boolean) => {
    setVisible(false);
    if (resolve) { resolve(v); setResolve(null); }
  };

  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={() => answer(false)}>
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
      <div className="relative bg-white dark:bg-gray-800 rounded-2xl shadow-2xl p-6 max-w-xs w-full animate-[scaleIn_0.15s_ease-out]" onClick={e => e.stopPropagation()}>
        <p className="text-center text-sm font-medium text-gray-800 dark:text-gray-200 mb-5">{msg}</p>
        <div className="flex gap-2">
          <button
            onClick={() => answer(false)}
            className="flex-1 py-2.5 rounded-xl text-sm font-medium bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
          >
            取消
          </button>
          <button
            onClick={() => answer(true)}
            className="flex-1 py-2.5 rounded-xl text-sm font-medium bg-red-500 text-white hover:bg-red-600 transition-colors shadow-lg shadow-red-500/20"
          >
            确认删除
          </button>
        </div>
      </div>
      <style>{`
        @keyframes scaleIn {
          from { opacity: 0; transform: scale(0.92); }
          to { opacity: 1; transform: scale(1); }
        }
      `}</style>
    </div>
  );
}
