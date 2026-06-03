import { useEffect, useState, useCallback } from 'react';

let _showToast: ((msg: string, type?: 'success' | 'error' | 'info') => void) | null = null;

export function showToast(msg: string, type: 'success' | 'error' | 'info' = 'success') {
  if (_showToast) _showToast(msg, type);
}

export default function ToastContainer() {
  const [toast, setToast] = useState<{ msg: string; type: string } | null>(null);
  const [visible, setVisible] = useState(false);

  const show = useCallback((msg: string, type = 'success') => {
    setToast({ msg, type });
    setVisible(true);
    setTimeout(() => setVisible(false), 2000);
    setTimeout(() => setToast(null), 2400);
  }, []);

  useEffect(() => {
    _showToast = show;
    return () => { _showToast = null; };
  }, [show]);

  if (!toast) return null;

  const colors: Record<string, string> = {
    success: 'bg-green-500',
    error: 'bg-red-500',
    info: 'bg-blue-500',
  };

  return (
    <div className="fixed bottom-20 sm:bottom-6 left-1/2 -translate-x-1/2 z-50 pointer-events-none">
      <div className={`px-4 py-2.5 rounded-xl text-white text-sm font-medium shadow-xl transition-all duration-300 ${
        visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'
      } ${colors[toast.type] || colors.success}`}>
        {toast.msg}
      </div>
    </div>
  );
}
